"use strict";

/**
 * 旅行否姐 · HTTP 服务
 *
 * 负责三件事：
 * 1. 提供静态网页（public/）；
 * 2. 提供 REST API，并定期结算到点的旅行；
 * 3. 通过 SSE（Server-Sent Events）把“有人回来了 / 广场有新明信片 /
 *    谁点赞了 / 在线人数变化”实时推给所有打开的页面。
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");

const { GameStore, GameError } = require("./lib/game");
const { MAX_PHOTO_BODY_BYTES, decodeImageDataUrl } = require("./lib/photos");
const {
  SESSION_TTL_MS,
  normalizeUsername,
  usernameKeyOf,
  validateUsername,
  validatePassword,
  hashPassword,
  verifyPassword,
  createSessionToken,
  hashSessionToken,
  readCookie,
  sessionCookie,
  clearSessionCookie
} = require("./lib/auth");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const DEFAULT_DATA_FILE = path.join(DATA_DIR, "store.json");
const CONFIG = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "game-data.json"), "utf8"));

const PLAYER_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const MAX_BODY_BYTES = 16 * 1024;
const HEARTBEAT_MS = 20_000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8"
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'"
  ].join("; ")
};

function assertPlayerId(value) {
  if (typeof value !== "string" || !PLAYER_ID_PATTERN.test(value)) {
    throw new GameError(400, "BAD_PLAYER_ID", "旅人编号格式不正确。");
  }
  return value;
}

function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      if (tooLarge) return;
      bytes += chunk.length;
      if (bytes > maxBytes) {
        tooLarge = true;
        reject(new GameError(413, "BODY_TOO_LARGE", "请求内容太大了。"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) return;
      if (chunks.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch {
        reject(new GameError(400, "BAD_JSON", "请求内容不是合法的 JSON。"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(body);
}

function sendText(res, status, text) {
  const body = Buffer.from(text, "utf8");
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function sseWrite(res, event, data) {
  if (res.writableEnded || res.destroyed) return;
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    /* 连接可能正好断开，清理逻辑会处理 */
  }
}

function createTravelServer(options = {}) {
  const dataFile = options.dataFile || DEFAULT_DATA_FILE;
  const uploadsDir = options.uploadsDir || path.join(path.dirname(dataFile), "uploads");
  const tickMs = options.tickMs || 1000;
  const quiet = Boolean(options.quiet);

  const store = new GameStore({ config: CONFIG });
  /** playerId -> Set<ServerResponse>，同一玩家的多个标签页只算一位在线旅人 */
  const clients = new Map();
  let tickTimer = null;
  let heartbeatTimer = null;
  let saveTimer = null;
  let saveQueued = false;
  let closed = false;
  let addressInfo = null;

  /* ---------------------------- 存档 ---------------------------- */

  function saveNow() {
    saveQueued = false;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      const tempFile = `${dataFile}.${process.pid}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(store.serialize(), null, 2), "utf8");
      fs.renameSync(tempFile, dataFile);
    } catch (error) {
      console.error("[save] 写入存档失败：", error.message);
    }
  }

  function scheduleSave() {
    saveQueued = true;
    if (saveTimer) return;
    saveTimer = setTimeout(saveNow, 180);
  }

  function loadStore() {
    let raw = null;
    if (fs.existsSync(dataFile)) {
      try {
        raw = JSON.parse(fs.readFileSync(dataFile, "utf8"));
      } catch (error) {
        const backup = `${dataFile}.corrupt-${Date.now()}`;
        try {
          fs.renameSync(dataFile, backup);
        } catch {
          /* 备份失败也不应该阻止服务启动 */
        }
        console.error(`[load] 存档损坏，已备份到 ${path.basename(backup)}，将重新开始。`);
        raw = null;
      }
    }
    if (raw) store.load(raw);
    if (store.wall.length === 0) store.seedWall();
    scheduleSave();
  }

  loadStore();

  /* ------------------------- 账户与会话 ------------------------- */

  function getSessionAccount(req, now = Date.now()) {
    const token = readCookie(req);
    if (!token) return null;
    return store.accountBySessionHash(hashSessionToken(token), now);
  }

  /**
   * 已登录请求永远使用账户绑定的旅人，忽略客户端传来的 playerId；
   * 未登录请求只允许操作未绑定账户的游客旅人，避免有人拿账户的玩家编号冒用。
   */
  function resolveViewer(req, suppliedPlayerId, now = Date.now()) {
    const account = getSessionAccount(req, now);
    if (account) {
      const player = store.ensureAccountPlayer(account, now);
      return { account, player };
    }
    if (!suppliedPlayerId) {
      throw new GameError(400, "BAD_PLAYER_ID", "缺少游客旅人编号。");
    }
    const playerId = assertPlayerId(suppliedPlayerId);
    const existing = store.players.get(playerId);
    if (existing && existing.accountId) {
      throw new GameError(401, "LOGIN_REQUIRED", "这个旅人已经绑定了账户，请先登录。");
    }
    const player = store.ensurePlayer(playerId, now);
    return { account: null, player };
  }

  function issueSession(req, account, now = Date.now()) {
    const token = createSessionToken();
    store.createSession({
      accountId: account.id,
      tokenHash: hashSessionToken(token),
      expiresAt: now + SESSION_TTL_MS,
      now
    });
    return sessionCookie(req, token, SESSION_TTL_MS);
  }

  function authPayload(account, player, now = Date.now()) {
    return {
      account: store.publicAccount(account),
      ...store.snapshot(player.id, now),
      now
    };
  }

  /* ------------------------- 实时消息 ------------------------- */

  function eachConnection(callback) {
    for (const set of clients.values()) {
      for (const res of set) callback(res);
    }
  }

  function broadcast(event, data) {
    eachConnection((res) => sseWrite(res, event, data));
  }

  function broadcastPlayer(playerId, event, data) {
    const set = clients.get(playerId);
    if (!set) return;
    for (const res of set) sseWrite(res, event, data);
  }

  function broadcastExceptPlayer(playerId, event, data) {
    for (const [id, set] of clients) {
      if (id === playerId) continue;
      for (const res of set) sseWrite(res, event, data);
    }
  }

  function broadcastPresence() {
    broadcast("presence", { online: store.onlineCount(), now: Date.now() });
  }

  function pushPlayer(player) {
    broadcastPlayer(player.id, "state", {
      player: store.publicPlayer(player),
      now: Date.now()
    });
  }

  /**
   * 把已经到点的旅行一次性结算，并通知相关页面。
   * 页面打开时、每秒定时器、服务重启后都会调用这里。
   */
  function processDueTrips(now = Date.now()) {
    let arrivals = [];
    try {
      arrivals = store.finishDueTrips(now);
    } catch (error) {
      console.error("[tick] 结算旅行失败：", error);
      return arrivals;
    }
    if (arrivals.length === 0) return arrivals;
    for (const arrival of arrivals) {
      const player = arrival.player;
      broadcastPlayer(player.id, "trip:return", {
        player: store.publicPlayer(player, now),
        card: arrival.card,
        isNewDestination: arrival.isNewDestination,
        isNewSouvenir: arrival.isNewSouvenir,
        now
      });
      // wall:new 里不再携带玩家编号，只带“是不是你的明信片”；发布者本人单独收到 mine:true 的版本。
      broadcastExceptPlayer(player.id, "wall:new", { post: store.publicWallPost(arrival.post) });
      broadcastPlayer(player.id, "wall:new", { post: store.publicWallPost(arrival.post, player.id) });
    }
    scheduleSave();
    return arrivals;
  }

  /* ------------------------- 静态文件 ------------------------- */

  async function serveStatic(req, res, pathname) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendText(res, 405, "405 · 只支持 GET");
    }
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return sendText(res, 400, "400 · 路径无法解析");
    }
    if (decoded === "/") decoded = "/index.html";
    const filePath = path.resolve(PUBLIC_DIR, `.${decoded}`);
    const relative = path.relative(PUBLIC_DIR, filePath);
    if (relative.startsWith("..") || path.isAbsolute(relative)) {
      return sendText(res, 403, "403 · 这条路不通");
    }

    let data;
    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) return sendText(res, 404, "404 · 找不到这页手账");
      data = await fs.promises.readFile(filePath);
    } catch {
      return sendText(res, 404, "404 · 找不到这页手账");
    }

    const type = MIME_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": type,
      "Content-Length": data.length,
      "Cache-Control": "no-cache",
      ...(decoded === "/sw.js" ? { "Service-Worker-Allowed": "/" } : {})
    });
    res.end(req.method === "HEAD" ? undefined : data);
  }

  /** 明信片照片库上传的文件：文件名由服务器生成，只允许 UUID + 图片后缀。 */
  async function serveUpload(req, res, pathname) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      return sendText(res, 405, "405 · 只支持 GET");
    }
    let name;
    try {
      name = decodeURIComponent(pathname.slice("/uploads/".length));
    } catch {
      return sendText(res, 400, "400 · 图片地址无法解析");
    }
    if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name)) {
      return sendText(res, 404, "404 · 找不到这张照片");
    }
    let data;
    try {
      data = await fs.promises.readFile(path.join(uploadsDir, name));
    } catch {
      return sendText(res, 404, "404 · 找不到这张照片");
    }
    const type = MIME_TYPES[path.extname(name).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": type,
      "Content-Length": data.length,
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=31536000, immutable"
    });
    res.end(req.method === "HEAD" ? undefined : data);
  }

  /* --------------------------- API --------------------------- */

  function handleSse(req, res, url) {
    let viewer;
    try {
      viewer = resolveViewer(req, url.searchParams.get("playerId"));
    } catch (error) {
      return sendJson(res, error.status || 400, { error: { code: error.code || "BAD_REQUEST", message: error.message } });
    }
    const playerId = viewer.player.id;

    res.writeHead(200, {
      ...SECURITY_HEADERS,
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write("retry: 2500\n\n");

    let set = clients.get(playerId);
    if (!set) {
      set = new Set();
      clients.set(playerId, set);
    }
    set.add(res);
    store.goOnline(playerId);
    scheduleSave();

    // 首次握手就把完整快照带过去，补上“REST 请求结束 -> SSE 连接建立”之间的空窗。
    const now = Date.now();
    sseWrite(res, "hello", {
      online: store.onlineCount(),
      now,
      account: viewer.account ? store.publicAccount(viewer.account) : null,
      ...store.snapshot(playerId, now)
    });
    broadcastPresence();

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      const connections = clients.get(playerId);
      if (connections) {
        connections.delete(res);
        if (connections.size === 0) {
          clients.delete(playerId);
          store.goOffline(playerId);
          broadcastPresence();
        }
      }
    };
    res.on("close", cleanup);
    res.on("error", cleanup);
  }

  async function handleApi(req, res, url) {
    const pathname = url.pathname;

    if (pathname === "/api/health" && req.method === "GET") {
      return sendJson(res, 200, {
        ok: true,
        service: "travel-foujie",
        time: Date.now(),
        online: store.onlineCount(),
        players: store.players.size,
        wall: store.wall.length,
        photos: store.photos.length,
        accounts: store.accounts.size
      });
    }

    if (pathname === "/api/stream" && req.method === "GET") {
      return handleSse(req, res, url);
    }

    if (pathname === "/api/auth/register" && req.method === "POST") {
      if (getSessionAccount(req)) {
        throw new GameError(409, "ALREADY_LOGGED_IN", "你已经登录了一个账户，请先退出再创建新的账户。");
      }
      const body = await readJsonBody(req);
      const username = validateUsername(body.username);
      const usernameKey = usernameKeyOf(username);
      const password = validatePassword(body.password);
      if (store.getAccountByUsernameKey(usernameKey)) {
        throw new GameError(409, "USERNAME_TAKEN", "这个账户名已经被使用了，换一个试试。");
      }

      let guestId;
      if (body.playerId) {
        guestId = assertPlayerId(body.playerId);
        const existing = store.players.get(guestId);
        if (existing && existing.accountId) {
          throw new GameError(409, "PLAYER_ALREADY_BOUND", "当前游客进度已经绑定过账户了，请直接登录。");
        }
      } else {
        guestId = crypto.randomUUID();
      }
      const guestPlayer = store.ensurePlayer(guestId);
      const passwordRecord = await hashPassword(password);
      const now = Date.now();
      // 异步哈希期间可能有另一个请求抢占了账户名或绑定了这个游客，所以再检查一次。
      if (store.getAccountByUsernameKey(usernameKey)) {
        throw new GameError(409, "USERNAME_TAKEN", "这个账户名已经被使用了，换一个试试。");
      }
      if (guestPlayer.accountId) {
        throw new GameError(409, "PLAYER_ALREADY_BOUND", "当前游客进度已经绑定过账户了，请直接登录。");
      }
      const account = store.createAccount({
        username,
        usernameKey,
        passwordHash: passwordRecord.passwordHash,
        passwordSalt: passwordRecord.passwordSalt,
        playerId: guestId,
        now
      });
      store.renamePlayer(guestId, username, now);
      const cookie = issueSession(req, account, now);
      scheduleSave();
      return sendJson(res, 200, authPayload(account, guestPlayer, now), { "Set-Cookie": cookie });
    }

    if (pathname === "/api/auth/login" && req.method === "POST") {
      const body = await readJsonBody(req);
      const usernameKey = usernameKeyOf(body.username);
      const password = typeof body.password === "string" ? body.password : "";
      const account = usernameKey && password ? store.getAccountByUsernameKey(usernameKey) : null;
      const passwordOk = await verifyPassword(password, account);
      if (!account || !passwordOk) {
        throw new GameError(401, "INVALID_CREDENTIALS", "账户名或密码不正确。");
      }
      const now = Date.now();
      const player = store.ensureAccountPlayer(account, now);
      store.renamePlayer(player.id, account.username, now);
      const cookie = issueSession(req, account, now);
      scheduleSave();
      return sendJson(res, 200, authPayload(account, player, now), { "Set-Cookie": cookie });
    }

    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const token = readCookie(req);
      if (token) {
        store.deleteSession(hashSessionToken(token));
        scheduleSave();
      }
      return sendJson(res, 200, { ok: true }, { "Set-Cookie": clearSessionCookie(req) });
    }

    if (pathname === "/api/friends" && req.method === "GET") {
      const viewer = resolveViewer(req, url.searchParams.get("playerId"));
      const now = Date.now();
      const friends = store.listFriends(viewer.player.id, now);
      scheduleSave();
      return sendJson(res, 200, {
        friendCode: viewer.player.friendCode,
        friends,
        now
      });
    }

    if (pathname === "/api/friends/add" && req.method === "POST") {
      const body = await readJsonBody(req);
      const viewer = resolveViewer(req, body.playerId);
      const now = Date.now();
      const target = store.addFriend(viewer.player.id, body.code, now);
      scheduleSave();
      broadcastPlayer(viewer.player.id, "friends:update", {
        reason: "added",
        byMe: true,
        friendName: target.name,
        now
      });
      broadcastPlayer(target.id, "friends:update", {
        reason: "added",
        byMe: false,
        friendName: viewer.player.name,
        now
      });
      return sendJson(res, 200, {
        friend: store.publicFriend(target, now),
        friends: store.listFriends(viewer.player.id, now),
        now
      });
    }

    if (pathname === "/api/friends/visit" && req.method === "GET") {
      const viewer = resolveViewer(req, url.searchParams.get("playerId"));
      const now = Date.now();
      const visit = store.visitFriend(viewer.player.id, url.searchParams.get("code"), now);
      scheduleSave();
      return sendJson(res, 200, {
        ...visit,
        now
      });
    }

    if (pathname === "/api/bootstrap" && req.method === "GET") {
      const viewer = resolveViewer(req, url.searchParams.get("playerId"));
      processDueTrips();
      const now = Date.now();
      scheduleSave();
      return sendJson(res, 200, {
        config: CONFIG,
        ...store.snapshot(viewer.player.id, now),
        account: viewer.account ? store.publicAccount(viewer.account) : null,
        online: store.onlineCount(),
        now
      });
    }

    if (pathname === "/api/garden/collect" && req.method === "POST") {
      const body = await readJsonBody(req);
      const viewer = resolveViewer(req, body.playerId);
      const result = store.collectGarden(viewer.player.id);
      pushPlayer(result.player);
      scheduleSave();
      return sendJson(res, 200, {
        player: store.publicPlayer(result.player),
        collected: result.collected,
        now: Date.now()
      });
    }

    if (pathname === "/api/home" && req.method === "POST") {
      const body = await readJsonBody(req);
      const viewer = resolveViewer(req, body.playerId);
      const player = store.updateHome(viewer.player.id, {
        name: body.name,
        latitude: body.latitude,
        longitude: body.longitude
      });
      pushPlayer(player);
      scheduleSave();
      return sendJson(res, 200, {
        player: store.publicPlayer(player),
        now: Date.now()
      });
    }

    if (pathname === "/api/trip/start" && req.method === "POST") {
      const body = await readJsonBody(req);
      const viewer = resolveViewer(req, body.playerId);
      const player = store.startTrip(viewer.player.id, {
        foodId: body.foodId,
        charmId: body.charmId || null
      });
      pushPlayer(player);
      scheduleSave();
      return sendJson(res, 200, {
        player: store.publicPlayer(player),
        now: Date.now()
      });
    }

    if (pathname === "/api/photos" && req.method === "POST") {
      const body = await readJsonBody(req, MAX_PHOTO_BODY_BYTES);
      const viewer = resolveViewer(req, body.playerId);
      const player = viewer.player;
      const limit = Number(CONFIG.game.photoLimit) || 1000;
      if (store.photos.length >= limit) {
        throw new GameError(409, "PHOTO_LIBRARY_FULL", `图文库最多保存 ${limit} 组图文，暂时不能再上传了。`);
      }
      const image = decodeImageDataUrl(body.dataUrl);
      const photoId = crypto.randomUUID();
      const filename = `${photoId}.${image.ext}`;
      fs.mkdirSync(uploadsDir, { recursive: true });
      const filePath = path.join(uploadsDir, filename);
      fs.writeFileSync(filePath, image.buffer, { flag: "wx" });
      let photo;
      try {
        photo = store.addPhoto({
          id: photoId,
          url: `/uploads/${filename}`,
          ownerId: player.id,
          ownerName: player.name,
          caption: body.caption,
          createdAt: Date.now()
        });
      } catch (error) {
        fs.rmSync(filePath, { force: true });
        throw error;
      }
      broadcast("photos:update", { photosCount: store.photos.length });
      scheduleSave();
      return sendJson(res, 200, {
        photo: store.publicPhoto(photo),
        photosCount: store.photos.length,
        now: Date.now()
      });
    }

    const likeMatch = pathname.match(/^\/api\/wall\/([^/]+)\/like$/);
    if (likeMatch && req.method === "POST") {
      const body = await readJsonBody(req);
      const viewer = resolveViewer(req, body.playerId);
      let postId;
      try {
        postId = decodeURIComponent(likeMatch[1]);
      } catch {
        throw new GameError(400, "BAD_POST_ID", "明信片编号格式不正确。");
      }
      const post = store.toggleLike(viewer.player.id, postId);
      broadcast("wall:like", { id: post.id, likes: post.likes });
      scheduleSave();
      return sendJson(res, 200, { post: store.publicWallPost(post, viewer.player.id) });
    }

    if (pathname === "/api/wall" && req.method === "GET") {
      const viewer = resolveViewer(req, url.searchParams.get("playerId"));
      return sendJson(res, 200, { wall: store.publicWall(viewer.player.id), now: Date.now() });
    }

    throw new GameError(404, "API_NOT_FOUND", "没有这个接口。");
  }

  async function handleRequest(req, res) {
    let url;
    try {
      url = new URL(req.url, "http://localhost");
    } catch {
      return sendText(res, 400, "400 · 请求地址无法解析");
    }

    if (url.pathname.startsWith("/uploads/")) {
      try {
        await serveUpload(req, res, url.pathname);
      } catch (error) {
        console.error("[uploads] 读取照片失败：", error);
        if (!res.headersSent) sendText(res, 500, "500 · 照片暂时打不开");
        else res.end();
      }
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        await handleApi(req, res, url);
      } catch (error) {
        if (res.headersSent) {
          res.end();
          return;
        }
        if (error instanceof GameError) {
          return sendJson(res, error.status, { error: { code: error.code, message: error.message } });
        }
        console.error(`[api] ${req.method} ${url.pathname} 出错：`, error);
        return sendJson(res, 500, {
          error: { code: "INTERNAL_ERROR", message: "服务器打了个喷嚏，请稍后再试。" }
        });
      }
      return;
    }

    try {
      await serveStatic(req, res, url.pathname);
    } catch (error) {
      console.error("[static] 读取文件失败：", error);
      if (!res.headersSent) sendText(res, 500, "500 · 页面暂时打不开");
      else res.end();
    }
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      console.error("[server] 未捕获错误：", error);
      if (!res.headersSent) sendText(res, 500, "500 · 服务器走神了");
      else res.end();
    });
  });

  function startTimers() {
    if (tickTimer) return;
    tickTimer = setInterval(() => processDueTrips(), tickMs);
    heartbeatTimer = setInterval(() => {
      eachConnection((res) => {
        if (!res.writableEnded && !res.destroyed) {
          try {
            res.write(": keep-alive\n\n");
          } catch {
            /* 下一轮 cleanup 会收尾 */
          }
        }
      });
    }, HEARTBEAT_MS);
  }

  function listen(port = Number(process.env.PORT) || 3000, host = process.env.HOST || "0.0.0.0") {
    return new Promise((resolve, reject) => {
      const onError = (error) => {
        server.off("listening", onListening);
        reject(error);
      };
      const onListening = () => {
        server.off("error", onError);
        const address = server.address();
        addressInfo = { port: address.port, host };
        startTimers();
        if (!quiet) {
          console.log("");
          console.log("  🌿 旅行否姐已经准备好出发");
          console.log(`  ➜ 本机访问： http://127.0.0.1:${address.port}`);
          const lanAddresses = Object.values(os.networkInterfaces())
            .flat()
            .filter((item) => item && item.family === "IPv4" && !item.internal)
            .map((item) => item.address);
          for (const lan of lanAddresses) {
            console.log(`  ➜ 局域网访问：http://${lan}:${address.port}`);
          }
          console.log(`  ➜ 存档文件： ${path.relative(ROOT, dataFile)}`);
          console.log(`  ➜ 照片目录： ${path.relative(ROOT, uploadsDir)}`);
          console.log("  按 Ctrl+C 结束服务\n");
        }
        resolve({ port: address.port, host });
      };
      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port, host);
    });
  }

  async function close() {
    if (closed) return;
    closed = true;
    if (tickTimer) clearInterval(tickTimer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    tickTimer = null;
    heartbeatTimer = null;
    for (const set of clients.values()) {
      for (const res of set) {
        try {
          res.end();
        } catch {
          /* 忽略已经断开的连接 */
        }
      }
    }
    clients.clear();
    for (const id of [...store.online]) store.goOffline(id);
    saveNow();
    await new Promise((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
      if (typeof server.closeAllConnections === "function") server.closeAllConnections();
    });
  }

  return {
    server,
    store,
    config: CONFIG,
    listen,
    close,
    processDueTrips,
    saveNow,
    get address() {
      return addressInfo;
    }
  };
}

async function main() {
  const app = createTravelServer({
    dataFile: process.env.DATA_FILE || undefined,
    uploadsDir: process.env.UPLOADS_DIR || undefined
  });
  try {
    await app.listen();
  } catch (error) {
    if (error.code === "EADDRINUSE") {
      console.error(`端口 ${Number(process.env.PORT) || 3000} 已被占用，可以换一个端口：PORT=3100 npm start`);
    } else {
      console.error("启动失败：", error);
    }
    process.exitCode = 1;
    return;
  }

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n收到 ${signal}，正在保存存档并关闭服务…`);
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

if (require.main === module) {
  main();
}

module.exports = { createTravelServer };
