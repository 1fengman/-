"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  GameStore,
  GameError,
  haversineKm,
  destinationDistanceKm,
  randomTripDurationSeconds
} = require("../lib/game");

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "game-data.json"), "utf8"));
const PLAYER = "unit-player-0001";

function createStore(random = () => 0.4, now = 1_700_000_000_000) {
  const store = new GameStore({ config: CONFIG, random });
  store.seedWall(now);
  return store;
}

test("新旅人带着初始三叶草，三叶草田按服务器时间生长并能离线累计", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  assert.equal(player.clovers, CONFIG.game.startingClovers);
  assert.equal(store.publicPlayer(player, now).garden.ready, 3);

  // 等待 3 个生长周期：3 株 -> 6 株
  const grown = store.publicPlayer(player, now + 3 * CONFIG.game.gardenRegenMs);
  assert.equal(grown.garden.ready, 6);

  const collectTime = now + 3 * CONFIG.game.gardenRegenMs + 2500;
  const collected = store.collectGarden(PLAYER, collectTime);
  assert.equal(collected.collected, 6);
  assert.equal(collected.player.clovers, 6 + 6);
  assert.equal(collected.player.garden.ready, 0);

  // 刚收完不会再立刻长出来
  assert.equal(store.collectGarden(PLAYER, collectTime + 100).collected, 0);

  // 再等两个周期，又会成熟 2 株
  assert.equal(store.publicPlayer(player, collectTime + 2 * CONFIG.game.gardenRegenMs).garden.ready, 2);
});

test("三叶草田有上限，长满后不会无限增长", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  const fullAt = now + 20 * CONFIG.game.gardenRegenMs;
  assert.equal(store.publicPlayer(player, fullAt).garden.ready, CONFIG.game.gardenCapacity);
  assert.equal(store.publicPlayer(player, fullAt + 10 * CONFIG.game.gardenRegenMs).garden.ready, CONFIG.game.gardenCapacity);
});

test("出发会扣旅费、记录行程，并且对浏览器隐藏目的地", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  store.ensurePlayer(PLAYER, now);
  const player = store.startTrip(PLAYER, { foodId: "riceball" }, now);

  assert.equal(player.clovers, 6 - 2);
  assert.equal(player.trip.foodId, "riceball");
  assert.equal(player.trip.destinationId, "kyoto");
  assert.equal(player.trip.messageIndex, 1);
  assert.equal(player.stats.trips, 1);
  const kyoto = CONFIG.destinations.find((item) => item.id === "kyoto");
  const expectedDistance = destinationDistanceKm(CONFIG, kyoto);
  const expectedDuration = randomTripDurationSeconds(CONFIG, () => 0.4);
  assert.equal(player.trip.distanceKm, expectedDistance);
  assert.equal(player.trip.durationSec, expectedDuration);
  assert.ok(player.trip.durationSec >= 1800 && player.trip.durationSec <= 86400);
  assert.equal(player.trip.returnAt, now + expectedDuration * 1000);

  const publicTrip = store.publicPlayer(player, now).trip;
  assert.equal(publicTrip.destinationId, undefined, "快照里不能泄露目的地");
  assert.equal(publicTrip.returnAt, now + expectedDuration * 1000);
  assert.equal(publicTrip.distanceKm, expectedDistance);
  assert.deepEqual(Object.keys(publicTrip).sort(), ["charmId", "distanceKm", "durationSec", "foodId", "id", "returnAt", "startedAt"]);

  assert.throws(
    () => store.startTrip(PLAYER, { foodId: "riceball" }, now + 1000),
    (error) => error instanceof GameError && error.code === "TRIP_ACTIVE" && error.status === 409
  );
});

test("三叶草不够、干粮不存在时出发会被拒绝", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);

  player.clovers = 1;
  assert.throws(
    () => store.startTrip(PLAYER, { foodId: "riceball" }, now),
    (error) => error instanceof GameError && error.code === "NOT_ENOUGH_CLOVERS"
  );

  player.clovers = 20;
  assert.throws(
    () => store.startTrip(PLAYER, { foodId: "not-a-food" }, now),
    (error) => error instanceof GameError && error.code === "FOOD_REQUIRED"
  );
  assert.throws(
    () => store.startTrip(PLAYER, { foodId: "riceball", charmId: "not-a-charm" }, now),
    (error) => error instanceof GameError && error.code === "CHARM_NOT_FOUND"
  );
});

test("到点后结算：明信片、目的地、纪念品、三叶草与广场同步生成", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  store.ensurePlayer(PLAYER, now);
  const player = store.startTrip(PLAYER, { foodId: "riceball" }, now);
  const returnAt = player.trip.returnAt;
  const tripDistance = player.trip.distanceKm;

  assert.equal(store.finishDueTrips(returnAt - 1).length, 0);
  const arrivals = store.finishDueTrips(returnAt);
  assert.equal(arrivals.length, 1);
  const arrival = arrivals[0];

  assert.equal(arrival.card.destinationId, "kyoto");
  assert.equal(arrival.card.caption, CONFIG.destinations.find((item) => item.id === "kyoto").messages[1]);
  assert.equal(arrival.isNewDestination, true);
  assert.equal(arrival.isNewSouvenir, true);
  assert.equal(arrival.card.rewards.souvenirId, "kyoto_sakura");
  assert.ok(arrival.card.rewards.clovers >= CONFIG.rarities.common.cloverBonus);
  assert.equal(arrival.card.distanceKm, tripDistance);

  assert.equal(player.trip, null);
  assert.equal(player.albums.kyoto.count, 1);
  assert.equal(player.souvenirs.kyoto_sakura, 1);
  assert.equal(player.postcards[0].id, arrival.card.id);
  assert.equal(player.clovers, 4 + arrival.card.rewards.clovers);

  const top = store.wall[0];
  assert.equal(top.id, arrival.card.id);
  assert.equal(top.playerId, PLAYER);
  assert.equal(top.isNpc, false);
  assert.equal(top.likes, 0);

  const publicTop = store.publicWallPost(top, PLAYER);
  assert.equal(publicTop.liked, false);
  assert.equal(publicTop.likedBy, undefined, "不能把其他玩家的点赞名单发给浏览器");
});

test("再次抵达同一个目的地只增加到访次数和纪念品数量", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0, now);
  const player = store.ensurePlayer(PLAYER, now);
  player.clovers = 50;

  const first = store.startTrip(PLAYER, { foodId: "riceball" }, now);
  assert.equal(first.trip.destinationId, "dali");
  store.finishDueTrips(first.trip.returnAt);

  const second = store.startTrip(PLAYER, { foodId: "riceball" }, now + 30_000);
  assert.equal(second.trip.destinationId, "dali");
  const arrivals = store.finishDueTrips(second.trip.returnAt);
  assert.equal(arrivals[0].isNewDestination, false);
  assert.equal(arrivals[0].isNewSouvenir, false);
  assert.equal(player.albums.dali.count, 2);
  assert.equal(player.souvenirs.dali_windbell, 2);
  assert.equal(player.postcards.length, 2);
});

test("护身符会把权重从寻常风景推向稀有与梦境", () => {
  // random 固定为 0.36：无护身符时落在“寻常”组，带小纸灯时落在“稀有”组。
  const now = 1_700_000_000_000;
  const plain = createStore(() => 0.36, now);
  const plainPlayer = plain.ensurePlayer(PLAYER, now);
  plainPlayer.clovers = 30;
  const plainTrip = plain.startTrip(PLAYER, { foodId: "riceball" }, now);
  assert.equal(CONFIG.destinations.find((item) => item.id === plainTrip.trip.destinationId).rarity, "common");

  const lucky = createStore(() => 0.36, now);
  const luckyPlayer = lucky.ensurePlayer(PLAYER, now);
  luckyPlayer.clovers = 30;
  const luckyTrip = lucky.startTrip(PLAYER, { foodId: "riceball", charmId: "lantern" }, now);
  assert.equal(luckyPlayer.clovers, 30 - 2 - 6);
  assert.equal(luckyTrip.trip.charmId, "lantern");
  assert.equal(CONFIG.destinations.find((item) => item.id === luckyTrip.trip.destinationId).rarity, "rare");
});

test("广场：种子明信片、点赞与取消点赞、按当前查看者返回 liked", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  store.seedWall(now);
  assert.equal(store.wall.length, 10);
  assert.ok(store.wall.every((post) => post.isNpc));

  const post = store.wall[0];
  const initialLikes = post.likes;
  store.toggleLike("viewer-a", post.id);
  store.toggleLike("viewer-b", post.id);
  assert.equal(post.likes, initialLikes + 2);
  assert.equal(store.publicWallPost(post, "viewer-a").liked, true);
  assert.equal(store.publicWallPost(post, "viewer-c").liked, false);

  store.toggleLike("viewer-a", post.id);
  assert.equal(post.likes, initialLikes + 1);
  assert.equal(store.publicWallPost(post, "viewer-a").liked, false);
  assert.equal(store.publicWallPost(post, "viewer-b").liked, true);

  assert.throws(
    () => store.toggleLike("viewer-a", "missing-post"),
    (error) => error instanceof GameError && error.code === "POST_NOT_FOUND"
  );
});

test("广场只保留最近 60 张，别人的点赞记录不会出现在对外数据中", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0, now);
  store.seedWall(now);
  store.toggleLike("someone-else", store.wall[0].id);

  for (let index = 0; index < 80; index += 1) {
    store.wall.unshift({
      id: `extra-${index}`,
      playerId: `player-${index}`,
      author: "测试旅人",
      isNpc: false,
      destinationId: "dali",
      caption: "测试",
      createdAt: now + index,
      likes: 0,
      likedBy: []
    });
  }
  const player = store.ensurePlayer("viewer-x", now);
  player.clovers = 1000;
  store.startTrip("viewer-x", { foodId: "riceball" }, now);
  const trip = player.trip;
  store.finishDueTrips(trip.returnAt);

  assert.equal(store.wall.length, CONFIG.game.wallLimit);
  for (const publicPost of store.publicWall("viewer-x")) {
    assert.equal(Object.prototype.hasOwnProperty.call(publicPost, "likedBy"), false);
    assert.equal(typeof publicPost.liked, "boolean");
  }
});

test("存档序列化再读回：玩家、行程和广场都能恢复", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  player.clovers = 30;
  store.startTrip(PLAYER, { foodId: "sandwich" }, now);
  const returnAt = player.trip.returnAt;
  store.toggleLike(PLAYER, store.wall[0].id);

  const restored = new GameStore({ config: CONFIG });
  restored.load(JSON.parse(JSON.stringify(store.serialize())));
  const restoredPlayer = restored.players.get(PLAYER);
  assert.ok(restoredPlayer);
  assert.equal(restoredPlayer.trip.foodId, "sandwich");
  assert.equal(restoredPlayer.trip.returnAt, returnAt);
  assert.equal(restored.wall.length, 10);
  assert.equal(restored.publicWallPost(restored.wall[0], PLAYER).liked, true);

  // 重启后按时间补结算，说明离线期间旅行仍然会完成
  const arrivals = restored.finishDueTrips(returnAt);
  assert.equal(arrivals.length, 1);
  assert.equal(restoredPlayer.trip, null);
  assert.equal(restoredPlayer.postcards.length, 1);
});

test("旅行时长在 30 分钟到 1 天之间随机，与距离无关", () => {
  const home = CONFIG.travel.home;
  const dali = CONFIG.destinations.find((item) => item.id === "dali");
  const lisbon = CONFIG.destinations.find((item) => item.id === "lisbon");
  const lisbonKm = haversineKm(home, lisbon);
  assert.ok(lisbonKm > haversineKm(home, dali) * 2);
  assert.equal(destinationDistanceKm(CONFIG, dali), Math.round(haversineKm(home, dali)));
  assert.equal(randomTripDurationSeconds(CONFIG, () => 0), 1800);
  assert.equal(randomTripDurationSeconds(CONFIG, () => 0.999999999), 86400);
  for (const roll of [0.01, 0.2, 0.5, 0.8, 0.99]) {
    const duration = randomTripDurationSeconds(CONFIG, () => roll);
    assert.ok(duration >= 1800 && duration <= 86400);
  }

  // 用同样的随机函数、不同干粮出发，时长完全一致：干粮不再影响时间。
  const raceStore = createStore(() => 0.4, 1_700_000_000_000);
  raceStore.ensurePlayer("race-riceball", 1_700_000_000_000);
  raceStore.ensurePlayer("race-pancake", 1_700_000_000_000);
  raceStore.ensurePlayer("race-pancake", 1_700_000_000_000).clovers = 20;
  const rice = raceStore.startTrip("race-riceball", { foodId: "riceball" }, 1_700_000_000_000);
  const cake = raceStore.startTrip("race-pancake", { foodId: "pancake" }, 1_700_000_000_000);
  assert.equal(rice.trip.durationSec, cake.trip.durationSec);
});

test("小屋默认在新疆，也可以每个玩家手动设置，并按新地址生成路线", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);

  assert.equal(store.publicPlayer(player, now).home.name, "新疆");
  assert.equal(store.publicPlayer(player, now).home.isDefault, true);

  store.updateHome(PLAYER, { name: "上海", latitude: 31.2304, longitude: 121.4737 }, now + 1);
  assert.equal(store.publicPlayer(player, now + 1).home.name, "上海");
  assert.equal(store.publicPlayer(player, now + 1).home.isDefault, false);

  player.clovers = 100;
  store.startTrip(PLAYER, { foodId: "riceball" }, now + 2);
  const kyoto = CONFIG.destinations.find((item) => item.id === "kyoto");
  const customHome = { latitude: 31.2304, longitude: 121.4737 };
  assert.equal(player.trip.homeName, "上海");
  assert.equal(player.trip.distanceKm, destinationDistanceKm(CONFIG, kyoto, customHome));
  assert.notEqual(player.trip.distanceKm, destinationDistanceKm(CONFIG, kyoto));

  const arrivals = store.finishDueTrips(player.trip.returnAt);
  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].card.homeName, "上海");
  assert.equal(store.wall[0].homeName, "上海");

  assert.throws(
    () => store.updateHome(PLAYER, { name: "", latitude: 0, longitude: 0 }),
    (error) => error instanceof GameError && error.code === "HOME_NAME_REQUIRED"
  );
  assert.throws(
    () => store.updateHome(PLAYER, { name: "上海", latitude: 91, longitude: 121 }),
    (error) => error instanceof GameError && error.code === "HOME_COORDS_INVALID"
  );
  assert.equal(player.home.name, "上海");
});

test("旧存档里没有地址标注的明信片保留成都路线，不跟随新默认地址改变", () => {
  const store = new GameStore({ config: CONFIG });
  store.load({
    players: {
      "old-player": {
        id: "old-player",
        name: "旧旅人",
        postcards: [{ id: "old-card", destinationId: "kyoto", caption: "旧明信片", distanceKm: 1234 }],
        trip: null
      }
    },
    wall: [{ id: "old-post", playerId: "old-player", destinationId: "kyoto", caption: "旧明信片", distanceKm: 1234 }]
  });
  assert.equal(store.players.get("old-player").postcards[0].homeName, "成都");
  assert.equal(store.wall[0].homeName, "成都");
});

test("明信片照片：从图文库随机抽取图文组，图片和文字一起出现在明信片与广场", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  player.clovers = 50;

  const photo = store.addPhoto({
    id: "photo-unit-1",
    url: "/uploads/photo-unit-1.jpg",
    ownerId: "another-player",
    ownerName: "阿澈",
    caption: "这是照片里想对你说的话。",
    createdAt: now
  });
  assert.equal(store.publicPhotos().length, 1);
  assert.equal(store.publicPhotos()[0].ownerId, undefined, "不把上传者的玩家编号发给浏览器");
  assert.equal(store.publicPhotos()[0].caption, "这是照片里想对你说的话。");
  assert.throws(
    () => store.addPhoto({
      id: "photo-no-caption",
      url: "/uploads/photo-no-caption.jpg",
      ownerId: "another-player",
      ownerName: "阿澈"
    }),
    (error) => error instanceof GameError && error.code === "PHOTO_CAPTION_REQUIRED"
  );

  store.startTrip(PLAYER, { foodId: "riceball" }, now);
  const returnAt = player.trip.returnAt;
  const arrivals = store.finishDueTrips(returnAt);
  assert.equal(arrivals.length, 1);
  assert.equal(arrivals[0].card.photo.id, photo.id);
  assert.equal(arrivals[0].card.photo.url, "/uploads/photo-unit-1.jpg");
  assert.equal(arrivals[0].card.photo.by, "阿澈");
  assert.equal(arrivals[0].card.caption, "这是照片里想对你说的话。");
  assert.equal(store.wall[0].photo.by, "阿澈");
  assert.equal(store.wall[0].caption, "这是照片里想对你说的话。");
});

test("图文库容量有上限，快照不带广场数据或整份图库", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  const limit = CONFIG.game.photoLimit;
  for (let index = 0; index < limit; index += 1) {
    store.addPhoto({
      id: `photo-${index}`,
      url: `/uploads/photo-${index}.jpg`,
      ownerId: PLAYER,
      ownerName: player.name,
      caption: `第 ${index} 张照片的话`,
      createdAt: now + index
    });
  }
  assert.equal(store.publicPhotos().length, limit);
  assert.throws(
    () => store.addPhoto({ id: "one-too-many", url: "/uploads/x.jpg", ownerId: PLAYER, ownerName: player.name, caption: "多出来的一张" }),
    (error) => error instanceof GameError && error.code === "PHOTO_LIBRARY_FULL"
  );

  const snapshot = store.snapshot(PLAYER, now);
  assert.equal(snapshot.wall, undefined, "广场改为点进广场时再单独加载");
  assert.equal(snapshot.photosCount, limit);
  assert.equal(snapshot.photos, undefined);
});

test("账户数据：绑定游客、重命名广场与照片署名，不把密码哈希交给前端", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const player = store.ensurePlayer(PLAYER, now);
  store.wall.unshift({
    id: "rename-post",
    playerId: PLAYER,
    author: "旧名字",
    destinationId: "kyoto",
    scene: "kyoto",
    rarity: "common",
    message: "测试明信片",
    likeCount: 0,
    likedBy: [],
    createdAt: now,
    isNpc: false
  });
  store.addPhoto({
    id: "rename-photo",
    url: "/uploads/rename.jpg",
    ownerId: PLAYER,
    ownerName: "旧名字",
    caption: "一张测试照片",
    createdAt: now
  });

  const account = store.createAccount({
    username: "阿否",
    usernameKey: "阿否",
    passwordHash: "not-the-real-hash",
    passwordSalt: "salt",
    playerId: PLAYER,
    now
  });
  assert.equal(player.accountId, account.id);
  assert.equal(store.getAccountByUsernameKey("阿否"), account);
  assert.throws(
    () => store.createAccount({
      username: "阿否",
      usernameKey: "阿否",
      passwordHash: "x",
      passwordSalt: "y",
      playerId: "another-player",
      now
    }),
    (error) => error instanceof GameError && error.code === "USERNAME_TAKEN"
  );
  assert.throws(
    () => store.createAccount({
      username: "另一个",
      usernameKey: "另一个",
      passwordHash: "x",
      passwordSalt: "y",
      playerId: PLAYER,
      now
    }),
    (error) => error instanceof GameError && error.code === "PLAYER_ALREADY_BOUND"
  );

  store.renamePlayer(PLAYER, "阿否", now);
  assert.equal(player.name, "阿否");
  assert.equal(store.wall.find((post) => post.id === "rename-post").author, "阿否");
  assert.equal(store.photos.find((photo) => photo.id === "rename-photo").ownerName, "阿否");

  const publicPost = store.publicWallPost(store.wall.find((post) => post.id === "rename-post"), PLAYER);
  assert.equal(publicPost.playerId, undefined);
  assert.equal(publicPost.mine, true);

  const publicAccount = store.publicAccount(account);
  assert.deepEqual(Object.keys(publicAccount).sort(), ["createdAt", "id", "username"]);
  assert.equal(publicAccount.passwordHash, undefined);

  store.createSession({ accountId: account.id, tokenHash: "session-hash", expiresAt: now + 1000, now });
  assert.equal(store.accountBySessionHash("session-hash", now + 900), account);
  assert.equal(store.accountBySessionHash("session-hash", now + 1001), null);
  assert.equal(store.accountBySessionHash("session-hash", now + 1002), null);
});

test("好友码：每个旅人有唯一好友码，互相添加后可以互访小屋", () => {
  const now = 1_700_000_000_000;
  const store = createStore(() => 0.4, now);
  const friendA = store.ensurePlayer("friend-a-0001", now);
  const friendB = store.ensurePlayer("friend-b-0001", now);
  const stranger = store.ensurePlayer("friend-c-0001", now);

  assert.match(friendA.friendCode, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.match(friendB.friendCode, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.notEqual(friendA.friendCode, friendB.friendCode);
  assert.equal(store.publicPlayer(friendA, now).friendCode, friendA.friendCode);

  const publicFriend = store.publicFriend(friendB, now);
  assert.equal(publicFriend.code, friendB.friendCode);
  assert.equal(publicFriend.id, undefined);
  assert.equal(publicFriend.status, "home");

  assert.throws(
    () => store.addFriend(friendA.id, friendA.friendCode, now),
    (error) => error instanceof GameError && error.code === "SELF_FRIEND"
  );
  assert.throws(
    () => store.addFriend(friendA.id, "ZZZZZZ", now),
    (error) => error instanceof GameError && error.code === "FRIEND_NOT_FOUND"
  );
  const formattedCode = `${friendB.friendCode.slice(0, 3)}-${friendB.friendCode.slice(3)}`;
  const target = store.addFriend(friendA.id, ` ${formattedCode.toLowerCase()} `, now);
  assert.equal(target.id, friendB.id);
  assert.equal(store.areFriends(friendA.id, friendB.id), true);
  assert.equal(store.areFriends(friendB.id, friendA.id), true);
  assert.throws(
    () => store.addFriend(friendA.id, friendB.friendCode, now),
    (error) => error instanceof GameError && error.code === "ALREADY_FRIENDS"
  );

  assert.throws(
    () => store.visitFriend(stranger.id, friendB.friendCode, now),
    (error) => error instanceof GameError && error.code === "NOT_FRIENDS"
  );
  const visit = store.visitFriend(friendB.id, friendA.friendCode, now);
  assert.equal(visit.friend.code, friendA.friendCode);
  assert.equal(visit.friend.name, friendA.name);
  assert.equal(visit.friend.trip, null);
  assert.equal(visit.friend.latestPostcard, null);
  assert.ok(visit.friendsSince > 0);

  const listA = store.listFriends(friendA.id, now);
  const listB = store.listFriends(friendB.id, now);
  assert.equal(listA.length, 1);
  assert.equal(listB.length, 1);
  assert.equal(listA[0].code, friendB.friendCode);
  assert.equal(listA[0].id, undefined);
  assert.equal(listA[0].friendsSince, now);

  const restored = new GameStore({ config: CONFIG, random: () => 0.4 });
  restored.load(JSON.parse(JSON.stringify(store.serialize())));
  assert.equal(restored.players.get(friendA.id).friendCode, friendA.friendCode);
  assert.equal(restored.players.get(friendB.id).friendCode, friendB.friendCode);
  assert.equal(restored.areFriends(friendA.id, friendB.id), true);
  assert.equal(restored.listFriends(friendA.id, now).length, 1);
});
