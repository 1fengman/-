"use strict";

/**
 * 旅行否姐 · 游戏规则层
 *
 * 这一层不接触 HTTP、文件或定时器，只负责“玩家的旅行如何结算”。
 * 输入是玩家 ID 与请求参数，输出是新的玩家存档；server.js 负责把它
 * 保存到磁盘并通过 SSE 推送给浏览器。
 */

const crypto = require("node:crypto");

class GameError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "GameError";
    this.status = status;
    this.code = code;
  }
}

const NAME_PREFIXES = ["晚风", "拾光", "云屿", "青柠", "松果", "雾岛", "栗子", "海盐", "南栀", "小满"];
const NAME_ROLES = ["旅人", "信使", "漫游者", "收藏家"];
const NAME_DIGITS = ["07", "11", "17", "21", "26", "33", "42", "58", "64", "79"];

const NPC_SEEDS = [
  { author: "阿澈", destinationId: "hokkaido", messageIndex: 0, hoursAgo: 0.6, likes: 14 },
  { author: "小满", destinationId: "dali", messageIndex: 2, hoursAgo: 1.8, likes: 9 },
  { author: "南栀", destinationId: "santorini", messageIndex: 0, hoursAgo: 3.2, likes: 21 },
  { author: "木木", destinationId: "kyoto", messageIndex: 1, hoursAgo: 5.4, likes: 7 },
  { author: "十一", destinationId: "iceland", messageIndex: 2, hoursAgo: 8.1, likes: 27 },
  { author: "团子", destinationId: "jiufen", messageIndex: 0, hoursAgo: 11.5, likes: 11 },
  { author: "阿橘", destinationId: "chiangmai", messageIndex: 0, hoursAgo: 16.2, likes: 18 },
  { author: "松子", destinationId: "venice", messageIndex: 1, hoursAgo: 21.4, likes: 6 },
  { author: "七七", destinationId: "lisbon", messageIndex: 2, hoursAgo: 27.3, likes: 8 },
  { author: "半糖", destinationId: "sahara", messageIndex: 1, hoursAgo: 33.8, likes: 23 }
];

const EARTH_RADIUS_KM = 6371;
const FRIEND_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const FRIEND_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
const PHOTO_CAPTION_MAX_LENGTH = 300;
const HOME_NAME_MAX_LENGTH = 30;
// 小屋地址还只能改配置文件时，旧明信片默认都是从成都出发的。
const LEGACY_HOME_NAME = "成都";

function normalizeFriendCode(value) {
  return String(value ?? "").normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function isFriendCode(value) {
  return FRIEND_CODE_PATTERN.test(normalizeFriendCode(value));
}

/** 球面距离（Haversine），用于按目的地远近计算旅行时间。 */
function haversineKm(a, b) {
  if (!a || !b) return 0;
  const lat1 = Number(a.latitude);
  const lon1 = Number(a.longitude);
  const lat2 = Number(b.latitude);
  const lon2 = Number(b.longitude);
  if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return 0;
  const toRadians = (value) => (value * Math.PI) / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 目的地距小屋的球面距离，仅用于明信片上的路线信息。 */
function destinationDistanceKm(config, destination, home = (config.travel || {}).home) {
  return Math.round(haversineKm(home, destination));
}

/**
 * 每次出发的旅行时长在配置区间内随机，包含两端：
 * 默认 30 分钟到 1 天；干粮不再影响时长，目的地抽签独立进行。
 */
function randomTripDurationSeconds(config, random = Math.random) {
  const travel = config.travel || {};
  const configuredMin = Number(travel.durationMinSeconds);
  const configuredMax = Number(travel.durationMaxSeconds);
  const first = Number.isFinite(configuredMin) && configuredMin > 0 ? configuredMin : 1800;
  const second = Number.isFinite(configuredMax) && configuredMax > 0 ? configuredMax : 86400;
  const minimum = Math.max(1, Math.min(first, second));
  const maximum = Math.max(minimum, Math.max(first, second));
  const roll = Math.max(0, Math.min(0.999999999, Number(random()) || 0));
  return Math.min(maximum, minimum + Math.floor(roll * (maximum - minimum + 1)));
}

class GameStore {
  constructor({ config, random = Math.random }) {
    this.config = config;
    this.random = random;
    this.players = new Map();
    this.wall = [];
    this.photos = [];
    this.accounts = new Map();
    this.sessions = new Map();
    this.usernameIndex = new Map();
    this.friendships = new Map();
    this.friendCodeIndex = new Map();
    this.online = new Set();
    this.foodById = new Map(config.foods.map((item) => [item.id, item]));
    this.charmById = new Map(config.charms.map((item) => [item.id, item]));
    this.destinationById = new Map(config.destinations.map((item) => [item.id, item]));
  }

  /* ------------------------------------------------------------------ */
  /* 存档读取与创建                                                      */
  /* ------------------------------------------------------------------ */

  load(raw) {
    if (!raw || typeof raw !== "object") return;
    this.players = new Map();
    if (raw.players && typeof raw.players === "object") {
      for (const [id, player] of Object.entries(raw.players)) {
        if (!player || typeof player !== "object") continue;
        this.players.set(id, this.#normalizePlayer(player, id));
      }
    }
    for (const player of this.players.values()) {
      if (player.trip) this.#markLegacyHome(player.trip);
      for (const card of player.postcards) this.#markLegacyHome(card);
    }
    this.friendCodeIndex = new Map();
    for (const player of this.players.values()) {
      let code = normalizeFriendCode(player.friendCode);
      if (!isFriendCode(code) || this.friendCodeIndex.has(code)) {
        code = this.#newFriendCode();
      }
      player.friendCode = code;
      this.friendCodeIndex.set(code, player.id);
    }
    this.wall = Array.isArray(raw.wall)
      ? raw.wall.filter((post) => post && post.id && post.destinationId).map((post) => this.#markLegacyHome(post))
      : [];
    this.photos = Array.isArray(raw.photos) ? raw.photos.filter((photo) => photo && photo.id && photo.url) : [];
    this.friendships = new Map();
    if (raw.friendships && typeof raw.friendships === "object") {
      for (const [key, value] of Object.entries(raw.friendships)) {
        const [a, b] = String(key).split("|");
        if (!this.players.has(a) || !this.players.has(b) || a === b) continue;
        this.friendships.set(this.#friendKey(a, b), { createdAt: Number(value?.createdAt) || Date.now() });
      }
    }
    this.accounts = new Map();
    this.usernameIndex = new Map();
    if (raw.accounts && typeof raw.accounts === "object") {
      for (const [id, account] of Object.entries(raw.accounts)) {
        if (!account || typeof account !== "object" || !account.username || !account.passwordHash) continue;
        const normalized = {
          id: account.id || id,
          username: account.username,
          usernameKey: account.usernameKey || String(account.username).toLowerCase(),
          passwordHash: account.passwordHash,
          passwordSalt: account.passwordSalt,
          playerId: account.playerId || null,
          createdAt: Number(account.createdAt) || Date.now()
        };
        this.accounts.set(normalized.id, normalized);
        this.usernameIndex.set(normalized.usernameKey, normalized.id);
      }
    }
    this.sessions = new Map();
    if (raw.sessions && typeof raw.sessions === "object") {
      const now = Date.now();
      for (const [hash, session] of Object.entries(raw.sessions)) {
        if (!session || !session.accountId || !Number.isFinite(Number(session.expiresAt))) continue;
        if (Number(session.expiresAt) <= now) continue;
        this.sessions.set(hash, {
          accountId: session.accountId,
          createdAt: Number(session.createdAt) || now,
          expiresAt: Number(session.expiresAt)
        });
      }
    }
  }

  serialize() {
    return {
      version: 1,
      savedAt: Date.now(),
      players: Object.fromEntries(this.players),
      wall: this.wall,
      photos: this.photos,
      accounts: Object.fromEntries(this.accounts),
      sessions: Object.fromEntries(this.sessions),
      friendships: Object.fromEntries(this.friendships)
    };
  }

  #normalizePlayer(player, fallbackId) {
    const now = Date.now();
    const id = player.id || fallbackId;
    return {
      id,
      name: typeof player.name === "string" && player.name ? player.name : this.#makeName(),
      clovers: Number.isFinite(player.clovers) ? Math.max(0, Math.floor(player.clovers)) : this.config.game.startingClovers,
      garden: {
        ready: Number.isFinite(player.garden?.ready) ? Math.max(0, Math.floor(player.garden.ready)) : 2,
        lastGrowAt: Number.isFinite(player.garden?.lastGrowAt) ? player.garden.lastGrowAt : now
      },
      trip: player.trip && typeof player.trip === "object" ? player.trip : null,
      accountId: typeof player.accountId === "string" ? player.accountId : null,
      friendCode: typeof player.friendCode === "string" ? player.friendCode : null,
      home: this.#normalizeHome(player.home),
      albums: player.albums && typeof player.albums === "object" ? player.albums : {},
      souvenirs: player.souvenirs && typeof player.souvenirs === "object" ? player.souvenirs : {},
      postcards: Array.isArray(player.postcards) ? player.postcards : [],
      stats: { trips: Number(player.stats?.trips) || 0 },
      createdAt: Number(player.createdAt) || now,
      updatedAt: Number(player.updatedAt) || now
    };
  }

  #normalizeHome(home) {
    if (!home || typeof home !== "object") return null;
    const name = typeof home.name === "string" ? home.name.trim() : "";
    const latitude = Number(home.latitude);
    const longitude = Number(home.longitude);
    if (!name || Array.from(name).length > HOME_NAME_MAX_LENGTH) return null;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    return {
      name,
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000
    };
  }

  /** 旧存档的明信片都是从旧默认小屋成都出发的，保留它们原来的路线标注。 */
  #markLegacyHome(entry) {
    if (entry && typeof entry === "object" && Number.isFinite(entry.distanceKm) && !entry.homeName) {
      entry.homeName = LEGACY_HOME_NAME;
    }
    return entry;
  }

  #makeName() {
    const pick = (list) => list[Math.floor(this.random() * list.length)];
    return `${pick(NAME_PREFIXES)}${pick(NAME_ROLES)}·${pick(NAME_DIGITS)}`;
  }

  #newFriendCode() {
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      const bytes = crypto.randomBytes(6);
      let code = "";
      for (const byte of bytes) code += FRIEND_CODE_ALPHABET[byte % FRIEND_CODE_ALPHABET.length];
      if (!this.friendCodeIndex.has(code)) return code;
    }
    throw new Error("无法生成唯一的好友码");
  }

  #friendKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  ensurePlayer(id, now = Date.now()) {
    let player = this.players.get(id);
    if (player) return player;
    player = {
      id,
      name: this.#makeName(),
      clovers: this.config.game.startingClovers,
      garden: { ready: 3, lastGrowAt: now },
      trip: null,
      accountId: null,
      friendCode: null,
      home: null,
      albums: {},
      souvenirs: {},
      postcards: [],
      stats: { trips: 0 },
      createdAt: now,
      updatedAt: now
    };
    player.friendCode = this.#newFriendCode();
    this.friendCodeIndex.set(player.friendCode, id);
    this.players.set(id, player);
    return player;
  }

  /* ------------------------------------------------------------------ */
  /* 对外快照                                                            */
  /* ------------------------------------------------------------------ */

  #homeOf(player) {
    if (player.home) return player.home;
    const fallback = this.config.travel?.home || {};
    return {
      name: fallback.name || "小屋",
      region: fallback.region || "",
      latitude: Number(fallback.latitude) || 0,
      longitude: Number(fallback.longitude) || 0
    };
  }

  publicHome(player) {
    const home = this.#homeOf(player);
    return {
      name: home.name,
      region: home.region || "",
      latitude: home.latitude,
      longitude: home.longitude,
      isDefault: !player.home
    };
  }

  /** 每个玩家可以把自己的小屋放在任何经纬度；只影响明信片上的路线距离。 */
  updateHome(id, { name, latitude, longitude } = {}, now = Date.now()) {
    const player = this.ensurePlayer(id, now);
    const text = String(name ?? "").trim();
    if (!text) throw new GameError(400, "HOME_NAME_REQUIRED", "给小屋起个名字吧。");
    if (Array.from(text).length > HOME_NAME_MAX_LENGTH) {
      throw new GameError(400, "HOME_NAME_TOO_LONG", `小屋地址名称最多 ${HOME_NAME_MAX_LENGTH} 字。`);
    }
    const missingCoord = (value) => value === "" || value === null || value === undefined;
    const lat = missingCoord(latitude) ? NaN : Number(latitude);
    const lng = missingCoord(longitude) ? NaN : Number(longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      throw new GameError(400, "HOME_COORDS_INVALID", "纬度需要在 -90 到 90 之间。");
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      throw new GameError(400, "HOME_COORDS_INVALID", "经度需要在 -180 到 180 之间。");
    }
    player.home = {
      name: text,
      latitude: Math.round(lat * 10000) / 10000,
      longitude: Math.round(lng * 10000) / 10000
    };
    player.updatedAt = now;
    return player;
  }

  /** 返回给浏览器的行程不能泄露目的地，否则“明信片惊喜”就没了。 */
  #publicTrip(player, trip) {
    if (!trip) return null;
    const destination = this.destinationById.get(trip.destinationId);
    const fallbackDistance = destination ? destinationDistanceKm(this.config, destination, this.#homeOf(player)) : 0;
    const fallbackDuration = Math.max(0, Math.round((trip.returnAt - trip.startedAt) / 1000));
    return {
      id: trip.id,
      foodId: trip.foodId,
      charmId: trip.charmId || null,
      startedAt: trip.startedAt,
      returnAt: trip.returnAt,
      durationSec: Number.isFinite(trip.durationSec) ? trip.durationSec : fallbackDuration,
      distanceKm: Number.isFinite(trip.distanceKm) ? trip.distanceKm : fallbackDistance
    };
  }

  publicPlayer(player, now = Date.now()) {
    this.#growGarden(player, now);
    return {
      id: player.id,
      name: player.name,
      clovers: player.clovers,
      garden: {
        ready: player.garden.ready,
        capacity: this.config.game.gardenCapacity,
        regenMs: this.config.game.gardenRegenMs,
        lastGrowAt: player.garden.lastGrowAt
      },
      trip: this.#publicTrip(player, player.trip),
      home: this.publicHome(player),
      albums: player.albums,
      souvenirs: player.souvenirs,
      postcards: player.postcards,
      stats: player.stats,
      friendCode: player.friendCode,
      createdAt: player.createdAt
    };
  }

  /** 对外只暴露“当前查看者是否点过赞”，不把其他玩家的编号列表发出去。 */
  publicWallPost(post, viewerId = null) {
    const { likedBy, playerId, ...rest } = post;
    return {
      ...rest,
      liked: Array.isArray(likedBy) && viewerId ? likedBy.includes(viewerId) : false,
      mine: Boolean(viewerId) && playerId === viewerId
    };
  }

  publicWall(viewerId = null) {
    return this.wall.map((post) => this.publicWallPost(post, viewerId));
  }

  publicPhoto(photo) {
    return {
      id: photo.id,
      url: photo.url,
      ownerName: photo.ownerName || "一位旅人",
      caption: photo.caption || "",
      createdAt: photo.createdAt || Date.now()
    };
  }

  publicPhotos() {
    return this.photos.map((photo) => this.publicPhoto(photo));
  }

  getPhoto(photoId) {
    return this.photos.find((photo) => photo.id === photoId) || null;
  }

  addPhoto({ id, url, ownerId, ownerName, caption, createdAt = Date.now() }) {
    const limit = Number(this.config.game.photoLimit) || 1000;
    if (this.photos.length >= limit) {
      throw new GameError(409, "PHOTO_LIBRARY_FULL", `图文库最多保存 ${limit} 组图文，暂时不能再上传了。`);
    }
    if (this.photos.some((photo) => photo.id === id)) {
      throw new GameError(409, "PHOTO_EXISTS", "这张照片已经在图文库里了。");
    }
    const text = String(caption ?? "").trim();
    if (!text) {
      throw new GameError(400, "PHOTO_CAPTION_REQUIRED", "上传照片时，顺手给这张明信片写一段文字吧。");
    }
    if (Array.from(text).length > PHOTO_CAPTION_MAX_LENGTH) {
      throw new GameError(400, "PHOTO_CAPTION_TOO_LONG", `明信片文字最多 ${PHOTO_CAPTION_MAX_LENGTH} 字。`);
    }
    const photo = {
      id,
      url,
      ownerId,
      ownerName,
      caption: text,
      createdAt
    };
    this.photos.unshift(photo);
    return photo;
  }

  snapshot(id, now = Date.now()) {
    const player = this.ensurePlayer(id, now);
    return {
      player: this.publicPlayer(player, now),
      photosCount: this.photos.length
    };
  }

  /* ------------------------------------------------------------------ */
  /* 账户与会话                                                          */
  /* ------------------------------------------------------------------ */

  publicAccount(account) {
    return {
      id: account.id,
      username: account.username,
      createdAt: account.createdAt
    };
  }

  getAccountByUsernameKey(usernameKey) {
    const accountId = this.usernameIndex.get(usernameKey);
    return accountId ? this.accounts.get(accountId) || null : null;
  }

  getAccount(accountId) {
    return this.accounts.get(accountId) || null;
  }

  /** 创建账户并把一个玩家（通常是当前游客）绑定上去。 */
  createAccount({ username, usernameKey, passwordHash, passwordSalt, playerId, now = Date.now() }) {
    if (this.usernameIndex.has(usernameKey)) {
      throw new GameError(409, "USERNAME_TAKEN", "这个账户名已经被使用了，换一个试试。");
    }
    const player = this.ensurePlayer(playerId, now);
    if (player.accountId) {
      throw new GameError(409, "PLAYER_ALREADY_BOUND", "当前游客进度已经绑定过账户了，请直接登录。");
    }
    const id = crypto.randomUUID();
    const account = {
      id,
      username,
      usernameKey,
      passwordHash,
      passwordSalt,
      playerId,
      createdAt: now
    };
    this.accounts.set(id, account);
    this.usernameIndex.set(usernameKey, id);
    player.accountId = id;
    player.updatedAt = now;
    return account;
  }

  /** 账户登录时取得它的旅人；万一旧数据指向不存在的玩家，就创建一个新的。 */
  ensureAccountPlayer(account, now = Date.now()) {
    let player = account.playerId ? this.players.get(account.playerId) : null;
    if (player) return player;
    const id = crypto.randomUUID();
    player = this.ensurePlayer(id, now);
    player.accountId = account.id;
    account.playerId = id;
    return player;
  }

  /** 注册时把广场署名、照片署名和玩家名一起换成账户名。 */
  renamePlayer(playerId, name, now = Date.now()) {
    const player = this.players.get(playerId);
    if (!player) return null;
    player.name = name;
    player.updatedAt = now;
    const ownedPhotoIds = new Set(
      this.photos.filter((photo) => photo.ownerId === playerId).map((photo) => photo.id)
    );
    for (const post of this.wall) {
      if (post.playerId === playerId) post.author = name;
      if (post.photo && ownedPhotoIds.has(post.photo.id)) post.photo.by = name;
    }
    for (const photo of this.photos) {
      if (photo.ownerId === playerId) photo.ownerName = name;
    }
    for (const owner of this.players.values()) {
      for (const card of owner.postcards || []) {
        if (card.photo && ownedPhotoIds.has(card.photo.id)) card.photo.by = name;
      }
    }
    return player;
  }

  createSession({ accountId, tokenHash, expiresAt, now = Date.now() }) {
    this.sessions.set(tokenHash, { accountId, createdAt: now, expiresAt });
  }

  accountBySessionHash(tokenHash, now = Date.now()) {
    const session = this.sessions.get(tokenHash);
    if (!session) return null;
    if (session.expiresAt <= now) {
      this.sessions.delete(tokenHash);
      return null;
    }
    return this.getAccount(session.accountId);
  }

  deleteSession(tokenHash) {
    this.sessions.delete(tokenHash);
  }

  /* ------------------------------------------------------------------ */
  /* 好友码与互访小屋                                                    */
  /* ------------------------------------------------------------------ */

  findPlayerByFriendCode(code) {
    const normalized = normalizeFriendCode(code);
    if (!isFriendCode(normalized)) return null;
    const playerId = this.friendCodeIndex.get(normalized);
    return playerId ? this.players.get(playerId) || null : null;
  }

  areFriends(playerId, otherId) {
    if (!playerId || !otherId || playerId === otherId) return false;
    return this.friendships.has(this.#friendKey(playerId, otherId));
  }

  /**
   * 输入好友码即建立双向好友关系，双方都能在好友页看到对方并拜访小屋。
   * 这是熟人游戏的轻量设计，没有单独的好友申请/审核流程。
   */
  addFriend(playerId, code, now = Date.now()) {
    const normalized = normalizeFriendCode(code);
    if (!isFriendCode(normalized)) {
      throw new GameError(400, "BAD_FRIEND_CODE", "好友码格式不正确，应该是 6 位字母数字，例如 ABC-DEF。");
    }
    const target = this.findPlayerByFriendCode(normalized);
    if (!target) {
      throw new GameError(404, "FRIEND_NOT_FOUND", "没有找到这个好友码。");
    }
    if (target.id === playerId) {
      throw new GameError(400, "SELF_FRIEND", "不能添加自己为好友。");
    }
    if (this.areFriends(playerId, target.id)) {
      throw new GameError(409, "ALREADY_FRIENDS", "你们已经是好友啦。");
    }
    this.ensurePlayer(playerId, now);
    this.friendships.set(this.#friendKey(playerId, target.id), { createdAt: now });
    return target;
  }

  /** 好友摘要不包含内部玩家编号，也不会把对方的手账全文发出来。 */
  publicFriend(player, now = Date.now()) {
    this.#growGarden(player, now);
    const souvenirCount = Object.values(player.souvenirs || {})
      .reduce((sum, count) => sum + (Number(count) || 0), 0);
    return {
      code: player.friendCode,
      name: player.name,
      online: this.online.has(player.id),
      status: player.trip ? "traveling" : "home",
      returnAt: player.trip ? player.trip.returnAt : null,
      clovers: player.clovers,
      garden: {
        ready: player.garden.ready,
        capacity: this.config.game.gardenCapacity,
        regenMs: this.config.game.gardenRegenMs
      },
      stats: {
        trips: Number(player.stats?.trips) || 0,
        postcards: player.postcards.length,
        destinations: Object.keys(player.albums || {}).length,
        souvenirs: souvenirCount
      }
    };
  }

  listFriends(playerId, now = Date.now()) {
    const friends = [];
    for (const [key, relation] of this.friendships) {
      const [a, b] = key.split("|");
      if (a !== playerId && b !== playerId) continue;
      const otherId = a === playerId ? b : a;
      const target = this.players.get(otherId);
      if (!target) continue;
      friends.push({
        ...this.publicFriend(target, now),
        friendsSince: relation.createdAt || now
      });
    }
    friends.sort((left, right) => {
      if (left.online !== right.online) return left.online ? -1 : 1;
      return String(left.name).localeCompare(String(right.name), "zh-CN");
    });
    return friends;
  }

  visitFriend(viewerId, code, now = Date.now()) {
    const normalized = normalizeFriendCode(code);
    if (!isFriendCode(normalized)) {
      throw new GameError(400, "BAD_FRIEND_CODE", "好友码格式不正确。");
    }
    const target = this.findPlayerByFriendCode(normalized);
    if (!target) {
      throw new GameError(404, "FRIEND_NOT_FOUND", "没有找到这个好友码。");
    }
    if (target.id === viewerId) {
      throw new GameError(400, "SELF_VISIT", "这是你自己的小屋，不用专程拜访啦。");
    }
    if (!this.areFriends(viewerId, target.id)) {
      throw new GameError(403, "NOT_FRIENDS", "你们还不是好友，先添加好友码才能互相拜访。");
    }
    const relation = this.friendships.get(this.#friendKey(viewerId, target.id));
    return {
      friend: {
        ...this.publicFriend(target, now),
        trip: this.#publicTrip(target, target.trip),
        latestPostcard: target.postcards[0] || null
      },
      friendsSince: relation ? relation.createdAt : null
    };
  }

  /* ------------------------------------------------------------------ */
  /* 三叶草田                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * 按服务器时间补算成熟的三叶草。未满时保留除不尽的余数，
   * 所以页面关闭、甚至服务器重启都不会吞掉玩家的等待时间。
   */
  #growGarden(player, now) {
    const { gardenCapacity: capacity, gardenRegenMs: regenMs } = this.config.game;
    const elapsed = Math.max(0, now - player.garden.lastGrowAt);
    const space = Math.max(0, capacity - player.garden.ready);
    const grown = Math.min(space, Math.floor(elapsed / regenMs));
    if (grown > 0) {
      player.garden.ready += grown;
      player.garden.lastGrowAt += grown * regenMs;
      if (player.garden.ready >= capacity) player.garden.lastGrowAt = now;
    } else if (player.garden.ready >= capacity) {
      player.garden.lastGrowAt = now;
    }
    return player.garden;
  }

  collectGarden(id, now = Date.now()) {
    const player = this.ensurePlayer(id, now);
    this.#growGarden(player, now);
    const collected = player.garden.ready;
    if (collected <= 0) return { player, collected: 0 };
    player.clovers += collected;
    player.garden.ready = 0;
    // 收完以后从“现在”开始重新计时，而不是把收菜前的余数带回来。
    player.garden.lastGrowAt = now;
    player.updatedAt = now;
    return { player, collected };
  }

  /* ------------------------------------------------------------------ */
  /* 出发与结算                                                          */
  /* ------------------------------------------------------------------ */

  /**
   * 护身符会把权重从“寻常”推向“稀有 / 梦境”。
   * 例如 36 点加成的纸灯：寻常 34、稀有 44.8、梦境 21.2。
   */
  #rarityWeights(rarityBonus = 0) {
    const bonus = Math.max(0, rarityBonus);
    return {
      common: Math.max(4, this.config.rarities.common.weight - bonus),
      rare: this.config.rarities.rare.weight + bonus * 0.55,
      epic: this.config.rarities.epic.weight + bonus * 0.45
    };
  }

  #pickDestination(rarityBonus) {
    const weights = this.#rarityWeights(rarityBonus);
    const total = Object.values(weights).reduce((sum, value) => sum + value, 0);
    let roll = this.random() * total;
    let rarity = "common";
    for (const [key, weight] of Object.entries(weights)) {
      if (roll < weight) {
        rarity = key;
        break;
      }
      roll -= weight;
    }
    const pool = this.config.destinations.filter((item) => item.rarity === rarity);
    return pool[Math.floor(this.random() * pool.length)] || this.config.destinations[0];
  }

  /**
   * 每趟旅行从「已配有明信片文字的图文库」中随机抽一组。
   * 图片和文字在入口处锁成一对，保证明信片上的图与话对应。
   */
  #pickPostcardPhoto() {
    const candidates = this.photos.filter((photo) => typeof photo.caption === "string" && photo.caption.trim());
    if (candidates.length === 0) return null;
    return candidates[Math.floor(this.random() * candidates.length)];
  }

  startTrip(id, { foodId, charmId = null } = {}, now = Date.now()) {
    const player = this.ensurePlayer(id, now);
    this.#growGarden(player, now);

    if (player.trip) {
      throw new GameError(409, "TRIP_ACTIVE", "否姐还在路上，等她寄回明信片再出发吧。");
    }
    const food = this.foodById.get(foodId);
    if (!food) throw new GameError(400, "FOOD_REQUIRED", "请先为否姐选一份干粮。");
    const charm = charmId ? this.charmById.get(charmId) : null;
    if (charmId && !charm) throw new GameError(400, "CHARM_NOT_FOUND", "没有找到这件护身符。");
    const cost = food.cost + (charm ? charm.cost : 0);
    if (player.clovers < cost) {
      throw new GameError(409, "NOT_ENOUGH_CLOVERS", `三叶草还差 ${cost - player.clovers} 株，去田里收一收吧。`);
    }

    const destination = this.#pickDestination(charm?.rarityBonus || 0);
    const messageIndex = Math.floor(this.random() * destination.messages.length);
    const postcardPhoto = this.#pickPostcardPhoto();
    const durationSec = randomTripDurationSeconds(this.config, this.random);
    const home = this.#homeOf(player);
    const distanceKm = destinationDistanceKm(this.config, destination, home);

    player.clovers -= cost;
    player.stats.trips += 1;
    player.trip = {
      id: crypto.randomUUID(),
      foodId: food.id,
      charmId: charm?.id || null,
      destinationId: destination.id,
      messageIndex,
      photoId: postcardPhoto ? postcardPhoto.id : null,
      startedAt: now,
      returnAt: now + durationSec * 1000,
      durationSec,
      distanceKm,
      homeName: home.name,
      rewardClovers: this.config.rarities[destination.rarity].cloverBonus + (this.random() < 0.35 ? 1 : 0)
    };
    player.updatedAt = now;
    return player;
  }

  /**
   * 结算所有到点的行程。返回每个刚回家的玩家与明信片，供 server.js 推送。
   */
  finishDueTrips(now = Date.now()) {
    const arrivals = [];
    for (const player of this.players.values()) {
      if (!player.trip || player.trip.returnAt > now) continue;
      arrivals.push(this.#finishTrip(player, now));
    }
    return arrivals;
  }

  #finishTrip(player, now) {
    const trip = player.trip;
    const destination = this.destinationById.get(trip.destinationId) || this.config.destinations[0];
    const souvenir = destination.souvenir;
    const photo = trip.photoId ? this.getPhoto(trip.photoId) : null;
    const libraryCaption = photo && typeof photo.caption === "string" ? photo.caption.trim() : "";
    const message = libraryCaption || destination.messages[trip.messageIndex] || destination.messages[0];
    const home = this.#homeOf(player);
    const distanceKm = Number.isFinite(trip.distanceKm)
      ? trip.distanceKm
      : destinationDistanceKm(this.config, destination, home);
    const durationSec = Number.isFinite(trip.durationSec)
      ? trip.durationSec
      : Math.max(0, Math.round((trip.returnAt - trip.startedAt) / 1000));
    const cardPhoto = photo ? { id: photo.id, url: photo.url, by: photo.ownerName } : null;

    const isNewDestination = !player.albums[destination.id];
    const isNewSouvenir = !player.souvenirs[souvenir.id];
    player.albums[destination.id] = {
      count: (player.albums[destination.id]?.count || 0) + 1,
      firstAt: player.albums[destination.id]?.firstAt || now,
      lastAt: now
    };
    player.souvenirs[souvenir.id] = (player.souvenirs[souvenir.id] || 0) + 1;
    player.clovers += trip.rewardClovers;

    const card = {
      id: trip.id,
      destinationId: destination.id,
      caption: message,
      createdAt: now,
      startedAt: trip.startedAt,
      foodId: trip.foodId,
      charmId: trip.charmId,
      distanceKm,
      homeName: trip.homeName || home.name,
      durationSec,
      photo: cardPhoto,
      rewards: {
        clovers: trip.rewardClovers,
        souvenirId: souvenir.id,
        isNewDestination,
        isNewSouvenir
      }
    };
    player.postcards.unshift(card);
    const maxCards = this.config.game.maxPostcards;
    if (player.postcards.length > maxCards) player.postcards.length = maxCards;

    const post = {
      id: card.id,
      playerId: player.id,
      author: player.name,
      isNpc: false,
      destinationId: destination.id,
      caption: message,
      distanceKm,
      homeName: trip.homeName || home.name,
      photo: cardPhoto,
      createdAt: now,
      likes: 0,
      likedBy: []
    };
    this.#addWallPost(post);

    player.trip = null;
    player.updatedAt = now;
    return { player, card, post, isNewDestination, isNewSouvenir };
  }

  /* ------------------------------------------------------------------ */
  /* 旅人广场                                                            */
  /* ------------------------------------------------------------------ */

  #addWallPost(post) {
    this.wall.unshift(post);
    const limit = this.config.game.wallLimit;
    if (this.wall.length > limit) this.wall.length = limit;
  }

  /**
   * 首次启动时放一些“其他旅人”的明信片，让广场一打开就有内容。
   * 之后所有新内容都来自真实玩家。
   */
  seedWall(now = Date.now()) {
    if (this.wall.length > 0) return;
    const seeded = NPC_SEEDS.map((seed, index) => {
      const destination = this.destinationById.get(seed.destinationId);
      if (!destination) return null;
      return {
        id: `npc-${destination.id}-${index}`,
        playerId: `npc-${index}`,
        author: seed.author,
        isNpc: true,
        destinationId: destination.id,
        caption: destination.messages[seed.messageIndex] || destination.messages[0],
        createdAt: now - Math.round(seed.hoursAgo * 60 * 60 * 1000),
        likes: seed.likes,
        likedBy: []
      };
    }).filter(Boolean);
    seeded.sort((a, b) => b.createdAt - a.createdAt);
    this.wall = seeded.slice(0, this.config.game.wallLimit);
  }

  findPost(postId) {
    return this.wall.find((post) => post.id === postId);
  }

  toggleLike(playerId, postId) {
    const post = this.findPost(postId);
    if (!post) throw new GameError(404, "POST_NOT_FOUND", "这张明信片已经被风带走了。");
    this.ensurePlayer(playerId);
    const likedBy = Array.isArray(post.likedBy) ? post.likedBy : (post.likedBy = []);
    const index = likedBy.indexOf(playerId);
    if (index >= 0) {
      likedBy.splice(index, 1);
      post.likes = Math.max(0, (Number(post.likes) || 0) - 1);
    } else {
      likedBy.push(playerId);
      post.likes = (Number(post.likes) || 0) + 1;
    }
    return post;
  }

  /* ------------------------------------------------------------------ */
  /* 在线状态（由 server.js 的 SSE 连接调用）                            */
  /* ------------------------------------------------------------------ */

  goOnline(playerId) {
    this.online.add(playerId);
  }

  goOffline(playerId) {
    this.online.delete(playerId);
  }

  onlineCount() {
    return this.online.size;
  }
}

module.exports = {
  GameStore,
  GameError,
  haversineKm,
  destinationDistanceKm,
  randomTripDurationSeconds,
  normalizeFriendCode,
  isFriendCode
};
