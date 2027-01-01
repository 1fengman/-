"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const { createTravelServer } = require("../server");

function tempDataFile() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "foujie-test-"));
  return {
    directory,
    dataFile: path.join(directory, "store.json"),
    clean() {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  };
}

async function startApp(t, dataFile) {
  const app = createTravelServer({ dataFile, tickMs: 40, quiet: true });
  await app.listen(0, "127.0.0.1");
  if (t) {
    t.after(async () => {
      await app.close();
    });
  }
  return { app, base: `http://127.0.0.1:${app.address.port}` };
}

async function requestJson(method, url, body, options = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (options.cookie) headers.Cookie = options.cookie;
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  return { status: response.status, headers: response.headers, payload };
}

function sessionCookieFrom(response) {
  const header = response.headers.get("set-cookie") || "";
  return header.split(";")[0];
}

/** 读取 SSE 的小工具：把所有事件存进数组，并支持等待某个事件出现。 */
function connectSse(url, cookie = "") {
  return new Promise((resolve, reject) => {
    const headers = { Accept: "text/event-stream" };
    if (cookie) headers.Cookie = cookie;
    const req = http.get(url, { headers }, (res) => {
      let buffer = "";
      const events = [];
      const waiters = [];

      const client = {
        status: res.statusCode,
        events,
        waitFor(type, predicate = () => true, timeout = 5000) {
          const existing = events.find((event) => event.type === type && predicate(event));
          if (existing) return Promise.resolve(existing);
          return new Promise((resolveWait, rejectWait) => {
            const waiter = { type, predicate, resolve: resolveWait, reject: rejectWait, timer: null };
            waiter.timer = setTimeout(() => {
              const index = waiters.indexOf(waiter);
              if (index >= 0) waiters.splice(index, 1);
              rejectWait(new Error(`等待 SSE 事件超时：${type}`));
            }, timeout);
            waiters.push(waiter);
          });
        },
        close() {
          req.destroy();
          res.destroy();
        }
      };

      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        buffer += chunk;
        let boundary;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          let type = "message";
          const dataLines = [];
          for (const line of block.split("\n")) {
            if (line.startsWith("event:")) type = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
          }
          if (dataLines.length === 0) continue;
          let data;
          try {
            data = JSON.parse(dataLines.join("\n"));
          } catch {
            data = dataLines.join("\n");
          }
          const event = { type, data };
          events.push(event);
          for (let index = waiters.length - 1; index >= 0; index -= 1) {
            const waiter = waiters[index];
            if (waiter.type === type && waiter.predicate(event)) {
              clearTimeout(waiter.timer);
              waiters.splice(index, 1);
              waiter.resolve(event);
            }
          }
        }
      });
      res.on("error", () => {});
      resolve(client);
    });
    req.on("error", reject);
  });
}

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
// 1×1 透明 PNG：服务端只校验文件头与声明格式，测试用它检查上传闭环。
const TINY_PNG_DATA_URL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

test("HTTP 接口：种子广场、三叶草、出发、结算与点赞", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const { app, base } = await startApp(t, temp.dataFile);
  const playerId = "api-player-0001";

  const index = await fetch(`${base}/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get("content-type"), /text\/html/);
  assert.match(index.headers.get("content-security-policy") || "", /default-src 'self'/);
  assert.match(await index.text(), /旅行否姐/);

  const image = await fetch(`${base}/assets/1798634192713.png`);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/png");
  const imageBytes = Buffer.from(await image.arrayBuffer());
  assert.equal(imageBytes.subarray(1, 4).toString("ascii"), "PNG", "立绘应当是一张真正的 PNG 图片");

  const health = await requestJson("GET", `${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal(health.payload.ok, true);
  assert.equal(health.payload.wall, 10);

  const invalid = await requestJson("GET", `${base}/api/bootstrap?playerId=bad`);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.payload.error.code, "BAD_PLAYER_ID");

  const bootstrap = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.payload.player.clovers, 6);
  assert.equal(bootstrap.payload.config.foods.length, 3);
  assert.equal(bootstrap.payload.wall, undefined, "首次加载不再带广场，点进广场时才请求");
  assert.equal(bootstrap.payload.photosCount, 0);
  assert.equal(bootstrap.payload.player.trip, null);

  const wall = await requestJson("GET", `${base}/api/wall?playerId=${playerId}`);
  assert.equal(wall.status, 200);
  assert.equal(wall.payload.wall.length, 10);
  assert.equal(wall.payload.wall[0].liked, false);
  assert.equal(wall.payload.wall[0].likedBy, undefined);

  const uploaded = await requestJson("POST", `${base}/api/photos`, {
    playerId,
    dataUrl: TINY_PNG_DATA_URL,
    caption: "这张照片里的话"
  });
  assert.equal(uploaded.status, 200);
  assert.match(uploaded.payload.photo.url, /^\/uploads\/[a-f0-9-]{36}\.png$/);
  assert.equal(uploaded.payload.photosCount, 1);
  const photoResponse = await fetch(`${base}${uploaded.payload.photo.url}`);
  assert.equal(photoResponse.status, 200);
  assert.equal(photoResponse.headers.get("content-type"), "image/png");
  assert.equal(Buffer.from(await photoResponse.arrayBuffer()).subarray(1, 4).toString("ascii"), "PNG");

  const collected = await requestJson("POST", `${base}/api/garden/collect`, { playerId });
  assert.equal(collected.status, 200);
  assert.ok(collected.payload.collected >= 3);
  assert.equal(collected.payload.player.clovers, 6 + collected.payload.collected);
  assert.equal(collected.payload.player.garden.ready, 0);

  const started = await requestJson("POST", `${base}/api/trip/start`, {
    playerId,
    foodId: "riceball",
    charmId: null
  });
  assert.equal(started.status, 200);
  assert.equal(started.payload.player.trip.foodId, "riceball");
  assert.equal(started.payload.player.trip.destinationId, undefined);
  assert.ok(started.payload.player.trip.durationSec > 0);
  assert.ok(started.payload.player.trip.distanceKm > 0);

  const secondStart = await requestJson("POST", `${base}/api/trip/start`, { playerId, foodId: "riceball" });
  assert.equal(secondStart.status, 409);
  assert.equal(secondStart.payload.error.code, "TRIP_ACTIVE");

  // 把内部行程的结束时间拨到过去，模拟时间自然流逝到点。
  const rawPlayer = app.store.players.get(playerId);
  rawPlayer.trip.returnAt = Date.now() - 1;
  app.processDueTrips(Date.now());

  const afterReturn = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
  assert.equal(afterReturn.payload.player.trip, null);
  assert.equal(afterReturn.payload.player.postcards.length, 1);
  assert.equal(afterReturn.payload.player.albums[afterReturn.payload.player.postcards[0].destinationId].count, 1);
  assert.equal(afterReturn.payload.player.postcards[0].photo.url, uploaded.payload.photo.url);
  assert.equal(afterReturn.payload.player.postcards[0].caption, "这张照片里的话");
  assert.ok(afterReturn.payload.player.postcards[0].distanceKm > 0);

  const afterWall = await requestJson("GET", `${base}/api/wall?playerId=${playerId}`);
  assert.equal(afterWall.payload.wall[0].playerId, undefined, "广场对外不再暴露玩家编号");
  assert.equal(afterWall.payload.wall[0].mine, true);
  assert.equal(afterWall.payload.wall[0].liked, false);
  assert.equal(afterWall.payload.wall[0].likedBy, undefined);
  assert.equal(afterWall.payload.wall[0].photo.url, uploaded.payload.photo.url);

  const postId = afterWall.payload.wall[0].id;
  const liked = await requestJson("POST", `${base}/api/wall/${encodeURIComponent(postId)}/like`, { playerId });
  assert.equal(liked.status, 200);
  assert.equal(liked.payload.post.liked, true);
  assert.equal(liked.payload.post.likes, 1);
  assert.equal(liked.payload.post.likedBy, undefined);

  const unliked = await requestJson("POST", `${base}/api/wall/${encodeURIComponent(postId)}/like`, { playerId });
  assert.equal(unliked.payload.post.liked, false);
  assert.equal(unliked.payload.post.likes, 0);

  const missing = await requestJson("POST", `${base}/api/wall/not-a-real-post/like`, { playerId });
  assert.equal(missing.status, 404);
  assert.equal(missing.payload.error.code, "POST_NOT_FOUND");

  const badHome = await requestJson("POST", `${base}/api/home`, {
    playerId,
    name: "",
    latitude: 0,
    longitude: 0
  });
  assert.equal(badHome.status, 400);
  assert.equal(badHome.payload.error.code, "HOME_NAME_REQUIRED");

  const badCoords = await requestJson("POST", `${base}/api/home`, {
    playerId,
    name: "上海",
    latitude: "",
    longitude: ""
  });
  assert.equal(badCoords.status, 400);
  assert.equal(badCoords.payload.error.code, "HOME_COORDS_INVALID");

  const updatedHome = await requestJson("POST", `${base}/api/home`, {
    playerId,
    name: "上海",
    latitude: 31.2304,
    longitude: 121.4737
  });
  assert.equal(updatedHome.status, 200);
  assert.equal(updatedHome.payload.player.home.name, "上海");
  assert.equal(updatedHome.payload.player.home.isDefault, false);
  const afterHome = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
  assert.equal(afterHome.payload.player.home.name, "上海");

  assert.equal(app.store.wall[0].likedBy.length, 0);
});

test("SSE 实时同步：在线人数、归来事件、广场新明信片与点赞", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const { app, base } = await startApp(t, temp.dataFile);
  const playerA = "sse-player-aaaa";
  const playerB = "sse-player-bbbb";

  await requestJson("GET", `${base}/api/bootstrap?playerId=${playerA}`);
  await requestJson("GET", `${base}/api/bootstrap?playerId=${playerB}`);

  const streamA = await connectSse(`${base}/api/stream?playerId=${playerA}`);
  t.after(() => streamA.close());
  const helloA = await streamA.waitFor("hello");
  assert.equal(helloA.data.player.id, playerA);
  assert.equal(helloA.data.wall, undefined, "SSE 握手也不提前推送广场");
  assert.equal(helloA.data.photosCount, 0);

  const streamB = await connectSse(`${base}/api/stream?playerId=${playerB}`);
  t.after(() => streamB.close());
  await streamB.waitFor("hello");
  await streamA.waitFor("presence", (event) => event.data.online === 2);
  assert.equal(streamA.status, 200);

  const health = await requestJson("GET", `${base}/api/health`);
  assert.equal(health.payload.online, 2);

  const uploaded = await requestJson("POST", `${base}/api/photos`, {
    playerId: playerA,
    dataUrl: TINY_PNG_DATA_URL,
    caption: "这是 SSE 测试用的明信片文字"
  });
  assert.equal(uploaded.status, 200);
  const photosEvent = await streamB.waitFor("photos:update", (event) => event.data.photosCount === 1);
  assert.equal(photosEvent.data.photosCount, 1);

  const started = await requestJson("POST", `${base}/api/trip/start`, {
    playerId: playerA,
    foodId: "riceball"
  });
  assert.equal(started.status, 200);

  // 不用真的等 20 秒：直接把内部结束时间拨到过去，再让结算函数跑一次。
  app.store.players.get(playerA).trip.returnAt = Date.now() - 1;
  app.processDueTrips(Date.now());

  const returned = await streamA.waitFor("trip:return", (event) => event.data.card);
  assert.equal(returned.data.player.id, playerA);
  assert.equal(returned.data.player.trip, null);
  assert.equal(returned.data.isNewDestination, true);
  assert.equal(returned.data.card.photo.url, uploaded.payload.photo.url);
  assert.equal(returned.data.card.caption, "这是 SSE 测试用的明信片文字");

  const newPost = await streamB.waitFor("wall:new", (event) => event.data.post.id === returned.data.card.id);
  assert.equal(newPost.data.post.mine, false);
  assert.equal(newPost.data.post.playerId, undefined);
  assert.equal(newPost.data.post.liked, false);
  assert.equal(newPost.data.post.likedBy, undefined);
  const ownPost = await streamA.waitFor("wall:new", (event) => event.data.post.id === returned.data.card.id);
  assert.equal(ownPost.data.post.mine, true);

  const postId = returned.data.card.id;
  const like = await requestJson("POST", `${base}/api/wall/${encodeURIComponent(postId)}/like`, { playerId: playerB });
  assert.equal(like.status, 200);
  assert.equal(like.payload.post.liked, true);

  const likeEvent = await streamA.waitFor("wall:like", (event) => event.data.id === postId && event.data.likes === 1);
  assert.equal(likeEvent.data.likes, 1);

  // 再点一次会变成 0，确保广播的是最新数字。
  await requestJson("POST", `${base}/api/wall/${encodeURIComponent(postId)}/like`, { playerId: playerB });
  await streamA.waitFor("wall:like", (event) => event.data.id === postId && event.data.likes === 0);

  const ownerWall = await requestJson("GET", `${base}/api/wall?playerId=${playerB}`);
  assert.equal(ownerWall.payload.wall.find((post) => post.id === postId).liked, false);
});

test("重启恢复：存档保留行程，服务器启动后能补结算离线期间完成的旅行", async () => {
  const temp = tempDataFile();
  const playerId = "restart-player-01";
  const options = { dataFile: temp.dataFile, tickMs: 40, quiet: true };
  let app = createTravelServer(options);
  try {
    await app.listen(0, "127.0.0.1");
    let base = `http://127.0.0.1:${app.address.port}`;
    await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
    const started = await requestJson("POST", `${base}/api/trip/start`, { playerId, foodId: "riceball" });
    assert.equal(started.status, 200);
    const tripId = started.payload.player.trip.id;
    app.saveNow();
    await app.close();

    assert.ok(fs.existsSync(temp.dataFile), "关闭服务时会写入存档文件");

    app = createTravelServer(options);
    await app.listen(0, "127.0.0.1");
    base = `http://127.0.0.1:${app.address.port}`;
    const restored = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
    assert.equal(restored.payload.player.trip.id, tripId);
    assert.equal(restored.payload.player.trip.returnAt > Date.now() - 5000, true);

    // 模拟玩家关闭页面期间时间流逝到行程结束，然后重新打开游戏。
    app.store.players.get(playerId).trip.returnAt = Date.now() - 1000;
    const after = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerId}`);
    assert.equal(after.payload.player.trip, null);
    assert.equal(after.payload.player.postcards.length, 1);
    assert.equal(after.payload.player.postcards[0].id, tripId);
    const afterWall = await requestJson("GET", `${base}/api/wall?playerId=${playerId}`);
    assert.equal(afterWall.payload.wall[0].id, tripId);
    await app.close();
  } finally {
    try {
      await app.close();
    } catch {
      /* 服务可能已经关闭 */
    }
    temp.clean();
  }
});

test("客户端与服务端的随机边界：请求体过大、非法 JSON、未知接口", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const { base } = await startApp(t, temp.dataFile);

  const notFound = await requestJson("GET", `${base}/api/no-such-endpoint`);
  assert.equal(notFound.status, 404);
  assert.equal(notFound.payload.error.code, "API_NOT_FOUND");

  const tooLarge = await fetch(`${base}/api/trip/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ playerId: "large-player-01", foodId: "riceball", padding: "x".repeat(20 * 1024) })
  });
  assert.equal(tooLarge.status, 413);
  assert.equal((await tooLarge.json()).error.code, "BODY_TOO_LARGE");

  const badJson = await fetch(`${base}/api/garden/collect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not-json"
  });
  assert.equal(badJson.status, 400);
  assert.equal((await badJson.json()).error.code, "BAD_JSON");

  const svgPhoto = await requestJson("POST", `${base}/api/photos`, {
    playerId: "photo-player-01",
    dataUrl: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjwvc3ZnPg=="
  });
  assert.equal(svgPhoto.status, 415);
  assert.equal(svgPhoto.payload.error.code, "PHOTO_TYPE");

  const fakePng = await requestJson("POST", `${base}/api/photos`, {
    playerId: "photo-player-01",
    dataUrl: "data:image/png;base64," + Buffer.from("this is not a real png file at all, just text").toString("base64")
  });
  assert.equal(fakePng.status, 415);
  assert.equal(fakePng.payload.error.code, "PHOTO_CONTENT");

  const noCaption = await requestJson("POST", `${base}/api/photos`, {
    playerId: "photo-player-01",
    dataUrl: TINY_PNG_DATA_URL
  });
  assert.equal(noCaption.status, 400);
  assert.equal(noCaption.payload.error.code, "PHOTO_CAPTION_REQUIRED");

  const traversal = await fetch(`${base}/assets/%2e%2e/%2e%2e/package.json`);
  assert.ok([403, 404].includes(traversal.status));

  // 操作后防抖存档会在约 180ms 内落盘，确认数据文件真的存在。
  await sleep(280);
  assert.equal(fs.existsSync(temp.dataFile), true);
});

test("账户：注册后跨设备登录共享同一旅人，未登录不能冒用绑定玩家", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const { app, base } = await startApp(t, temp.dataFile);

  const guestId = "auth-guest-0001";
  const collected = await requestJson("POST", `${base}/api/garden/collect`, { playerId: guestId });
  assert.equal(collected.status, 200);
  const started = await requestJson("POST", `${base}/api/trip/start`, { playerId: guestId, foodId: "riceball" });
  assert.equal(started.status, 200);
  const tripId = started.payload.player.trip.id;
  const cloversBefore = started.payload.player.clovers;
  const friendCodeBefore = started.payload.player.friendCode;

  const username = "旅人Alice";
  const password = "secret123";
  const registered = await requestJson("POST", `${base}/api/auth/register`, { username, password, playerId: guestId });
  assert.equal(registered.status, 200);
  assert.equal(registered.payload.account.username, username);
  assert.equal(registered.payload.account.passwordHash, undefined);
  assert.equal(registered.payload.player.id, guestId);
  assert.equal(registered.payload.player.name, username);
  assert.equal(registered.payload.player.clovers, cloversBefore);
  assert.equal(registered.payload.player.trip.id, tripId);
  assert.equal(registered.payload.player.friendCode, friendCodeBefore);
  const cookie = sessionCookieFrom(registered);
  assert.match(cookie, /^foujie_session=/);
  const setCookie = registered.headers.get("set-cookie") || "";
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);

  const storedAccount = [...app.store.accounts.values()].find((account) => account.username === username);
  assert.ok(storedAccount);
  assert.notEqual(storedAccount.passwordHash, password);
  assert.equal(storedAccount.passwordHash.includes(password), false);
  assert.ok(storedAccount.passwordSalt.length >= 32);

  const duplicate = await requestJson("POST", `${base}/api/auth/register`, {
    username: "旅人alice",
    password,
    playerId: "auth-guest-0002"
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.payload.error.code, "USERNAME_TAKEN");

  const badUsername = await requestJson("POST", `${base}/api/auth/register`, {
    username: "a",
    password,
    playerId: "auth-guest-0003"
  });
  assert.equal(badUsername.status, 400);
  assert.equal(badUsername.payload.error.code, "BAD_USERNAME");
  const badPassword = await requestJson("POST", `${base}/api/auth/register`, {
    username: "another_player",
    password: "123",
    playerId: "auth-guest-0004"
  });
  assert.equal(badPassword.status, 400);
  assert.equal(badPassword.payload.error.code, "BAD_PASSWORD");

  const wrongPassword = await requestJson("POST", `${base}/api/auth/login`, { username, password: "wrong-password" });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.payload.error.code, "INVALID_CREDENTIALS");

  // 账户绑定的玩家编号不能再被未登录请求直接使用。
  const hijack = await requestJson("GET", `${base}/api/bootstrap?playerId=${guestId}`);
  assert.equal(hijack.status, 401);
  assert.equal(hijack.payload.error.code, "LOGIN_REQUIRED");

  const login = await requestJson("POST", `${base}/api/auth/login`, { username, password });
  assert.equal(login.status, 200);
  assert.equal(login.payload.player.id, guestId);
  assert.equal(login.payload.player.clovers, cloversBefore);
  assert.equal(login.payload.player.trip.id, tripId);
  const cookieB = sessionCookieFrom(login);

  // 新“设备”带上 cookie 后，即使 URL 里塞的是别的游客编号，也只会拿到账户绑定的旅人。
  const otherDevice = await requestJson(
    "GET",
    `${base}/api/bootstrap?playerId=some-other-guest`,
    undefined,
    { cookie: cookieB }
  );
  assert.equal(otherDevice.status, 200);
  assert.equal(otherDevice.payload.account.username, username);
  assert.equal(otherDevice.payload.player.id, guestId);
  assert.equal(otherDevice.payload.player.trip.id, tripId);

  const loginCookieBoot = await requestJson(
    "GET",
    `${base}/api/bootstrap?playerId=${guestId}`,
    undefined,
    { cookie }
  );
  assert.equal(loginCookieBoot.status, 200);
  assert.equal(loginCookieBoot.payload.account.username, username);

  const logout = await requestJson("POST", `${base}/api/auth/logout`, {}, { cookie: cookieB });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie") || "", /Max-Age=0/);
  const afterLogout = await requestJson(
    "GET",
    `${base}/api/bootstrap?playerId=${guestId}`,
    undefined,
    { cookie: cookieB }
  );
  assert.equal(afterLogout.status, 401);
  assert.equal(afterLogout.payload.error.code, "LOGIN_REQUIRED");
});

test("账户：会话和密码哈希在服务重启后仍然可用", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const first = await startApp(null, temp.dataFile);

  const guestId = "restart-account-guest";
  const username = "重启旅人";
  const password = "restart-secret";
  await requestJson("GET", `${first.base}/api/bootstrap?playerId=${guestId}`);
  const registered = await requestJson("POST", `${first.base}/api/auth/register`, { username, password, playerId: guestId });
  assert.equal(registered.status, 200);
  const cookie = sessionCookieFrom(registered);
  await sleep(300);
  await first.app.close();

  const rawStore = fs.readFileSync(temp.dataFile, "utf8");
  assert.ok(rawStore.includes("passwordHash"));
  assert.equal(rawStore.includes(password), false);

  const second = await startApp(t, temp.dataFile);
  const login = await requestJson("POST", `${second.base}/api/auth/login`, { username, password });
  assert.equal(login.status, 200);
  assert.equal(login.payload.account.username, username);
  assert.equal(login.payload.player.id, guestId);

  const restoredCookie = await requestJson(
    "GET",
    `${second.base}/api/bootstrap?playerId=restart-other-guest`,
    undefined,
    { cookie }
  );
  assert.equal(restoredCookie.status, 200);
  assert.equal(restoredCookie.payload.account.username, username);
  assert.equal(restoredCookie.payload.player.id, guestId);
});

test("好友码：添加后双方互相出现在列表，并且可以互访小屋", async (t) => {
  const temp = tempDataFile();
  t.after(() => temp.clean());
  const { base } = await startApp(t, temp.dataFile);

  const playerA = "friend-api-a-0001";
  const playerB = "friend-api-b-0001";
  const playerC = "friend-api-c-0001";
  const bootA = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerA}`);
  const bootB = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerB}`);
  const bootC = await requestJson("GET", `${base}/api/bootstrap?playerId=${playerC}`);
  const codeA = bootA.payload.player.friendCode;
  const codeB = bootB.payload.player.friendCode;
  assert.match(codeA, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.match(codeB, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(codeA, codeB);

  const streamB = await connectSse(`${base}/api/stream?playerId=${playerB}`);
  await streamB.waitFor("hello");
  const formattedCodeB = `${codeB.slice(0, 3)}-${codeB.slice(3)}`.toLowerCase();
  const added = await requestJson("POST", `${base}/api/friends/add`, { playerId: playerA, code: ` ${formattedCodeB} ` });
  assert.equal(added.status, 200);
  assert.equal(added.payload.friend.name, bootB.payload.player.name);
  assert.equal(added.payload.friend.code, codeB);
  assert.equal(added.payload.friend.id, undefined);
  assert.equal(added.payload.friends.length, 1);

  const announcement = await streamB.waitFor("friends:update", (event) => event.data.byMe === false);
  assert.equal(announcement.data.friendName, bootA.payload.player.name);

  const listA = await requestJson("GET", `${base}/api/friends?playerId=${playerA}`);
  const listB = await requestJson("GET", `${base}/api/friends?playerId=${playerB}`);
  assert.equal(listA.status, 200);
  assert.equal(listB.status, 200);
  assert.equal(listA.payload.friends.length, 1);
  assert.equal(listB.payload.friends.length, 1);
  assert.equal(listA.payload.friends[0].code, codeB);
  assert.equal(listB.payload.friends[0].code, codeA);
  assert.equal(listA.payload.friendCode, codeA);
  assert.equal(listA.payload.friends[0].id, undefined);

  const visitAB = await requestJson("GET", `${base}/api/friends/visit?playerId=${playerA}&code=${codeB}`);
  assert.equal(visitAB.status, 200);
  assert.equal(visitAB.payload.friend.name, bootB.payload.player.name);
  assert.equal(visitAB.payload.friend.code, codeB);
  assert.equal(visitAB.payload.friend.status, "home");
  assert.equal(visitAB.payload.friend.latestPostcard, null);
  assert.equal(visitAB.payload.friend.garden.capacity > 0, true);
  const visitBA = await requestJson("GET", `${base}/api/friends/visit?playerId=${playerB}&code=${codeA}`);
  assert.equal(visitBA.status, 200);
  assert.equal(visitBA.payload.friend.name, bootA.payload.player.name);

  const strangerVisit = await requestJson("GET", `${base}/api/friends/visit?playerId=${playerC}&code=${codeB}`);
  assert.equal(strangerVisit.status, 403);
  assert.equal(strangerVisit.payload.error.code, "NOT_FRIENDS");
  const already = await requestJson("POST", `${base}/api/friends/add`, { playerId: playerA, code: codeB });
  assert.equal(already.status, 409);
  assert.equal(already.payload.error.code, "ALREADY_FRIENDS");
  const selfAdd = await requestJson("POST", `${base}/api/friends/add`, { playerId: playerA, code: codeA });
  assert.equal(selfAdd.status, 400);
  assert.equal(selfAdd.payload.error.code, "SELF_FRIEND");
  const badCode = await requestJson("POST", `${base}/api/friends/add`, { playerId: playerA, code: "ABC" });
  assert.equal(badCode.status, 400);
  assert.equal(badCode.payload.error.code, "BAD_FRIEND_CODE");
  const selfVisit = await requestJson("GET", `${base}/api/friends/visit?playerId=${playerA}&code=${codeA}`);
  assert.equal(selfVisit.status, 400);
  assert.equal(selfVisit.payload.error.code, "SELF_VISIT");
  streamB.close();
});
