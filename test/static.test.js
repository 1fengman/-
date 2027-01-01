"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { LocalGame, destinationDistanceKm, randomTripDurationSeconds } = require("../static/engine");
require("../static/scenes.js");

const CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "game-data.json"), "utf8"));

function createGame(random = () => 0.4, now = 1_700_000_000_000) {
  const game = new LocalGame({ config: CONFIG, random });
  game.load(null);
  game.player.garden = { ready: 3, lastGrowAt: now };
  game.player.createdAt = now;
  return game;
}

test("单机版默认小屋在新疆，三叶草按真实时间生长并能离线累计", () => {
  const now = 1_700_000_000_000;
  const game = createGame(() => 0.4, now);
  const player = game.player;
  assert.equal(player.clovers, CONFIG.game.startingClovers);
  assert.equal(game.homeOf().name, "新疆");
  assert.equal(game.gardenSnapshot(now).ready, 3);
  assert.equal(game.gardenSnapshot(now + 3 * CONFIG.game.gardenRegenMs).ready, 6);
  const collected = game.collectGarden(now + 3 * CONFIG.game.gardenRegenMs + 100);
  assert.equal(collected.collected, 6);
  assert.equal(player.clovers, CONFIG.game.startingClovers + 6);
  assert.equal(game.collectGarden(now + 3 * CONFIG.game.gardenRegenMs + 200).collected, 0);
});

test("单机出发会扣旅费、生成 30 分钟到 1 天的随机时长，并拒绝重复出发", () => {
  const now = 1_700_000_000_000;
  const game = createGame(() => 0.4, now);
  const player = game.player;
  const trip = game.startTrip({ foodId: "riceball" }, now);
  assert.equal(player.clovers, 4);
  assert.equal(player.stats.trips, 1);
  assert.equal(trip.foodId, "riceball");
  assert.ok(trip.durationSec >= 1800 && trip.durationSec <= 86400);
  assert.equal(trip.durationSec, randomTripDurationSeconds(CONFIG, () => 0.4));
  assert.ok(Array.isArray(CONFIG.destinations[0].images) && CONFIG.destinations[0].images.length > 1);
  assert.ok(CONFIG.destinations.every((destination) => Array.isArray(destination.images) && destination.images.length > 1));
  const destination = CONFIG.destinations.find((item) => item.id === trip.destinationId);
  assert.ok(destination.images.includes(trip.imageId));
  assert.equal(trip.homeName, "新疆");
  assert.throws(() => game.startTrip({ foodId: "riceball" }, now + 1000), (error) => error.code === "TRIP_ACTIVE");
});

test("到点结算会生成明信片、图鉴和纪念品；单机版没有照片和广场字段", () => {
  const now = 1_700_000_000_000;
  const game = createGame(() => 0.4, now);
  const player = game.player;
  game.startTrip({ foodId: "riceball" }, now);
  const trip = player.trip;
  assert.equal(game.finishDueTrip(trip.returnAt - 1), null);
  const arrival = game.finishDueTrip(trip.returnAt);
  assert.ok(arrival);
  assert.equal(player.trip, null);
  assert.equal(player.postcards.length, 1);
  assert.equal(arrival.card.destinationId, trip.destinationId);
  assert.equal(arrival.card.photo, undefined);
  assert.equal(arrival.card.imageId, trip.imageId);
  assert.equal(trip.imageId, CONFIG.destinations.find((item) => item.id === trip.destinationId).images[Math.floor(0.4 * 3)]);
  assert.equal(arrival.card.homeName, "新疆");
  assert.equal(player.albums[trip.destinationId].count, 1);
  assert.equal(Object.values(player.souvenirs).reduce((sum, count) => sum + count, 0), 1);
  assert.equal("wall" in player, false);
});

test("每个地点的多张图片都能被场景渲染器识别", () => {
  for (const destination of CONFIG.destinations) {
    for (const image of destination.images) {
      const base = image.split("--")[0];
      assert.ok(globalThis.Scenes.available.includes(base), `unknown scene ${base}`);
      if (image.includes("--")) {
        const mood = image.split("--")[1];
        assert.ok(globalThis.Scenes.moods.includes(mood), `unknown mood ${mood}`);
      }
      assert.match(globalThis.Scenes.render(image), /^<svg/);
    }
  }
});

test("本地名字、立绘装饰和小屋地址可以修改并随存档保存", () => {
  const now = 1_700_000_000_000;
  const game = createGame(() => 0.4, now);
  const player = game.player;
  game.updateProfile({ name: "小满", petName: "阿否" }, now);
  game.updateHome({ name: "上海", latitude: 31.2304, longitude: 121.4737 }, now);
  game.setDecoration("head", "flower-crown", now);
  game.setDecoration("neck", "scarf", now);
  game.setDecoration("back", "wings", now);
  assert.equal(player.name, "小满");
  assert.equal(player.petName, "阿否");
  assert.equal(game.homeOf().name, "上海");
  assert.deepEqual(player.decorations, { back: "wings", head: "flower-crown", neck: "scarf" });

  const restored = new LocalGame({ config: CONFIG });
  restored.load(JSON.parse(JSON.stringify(game.serialize())));
  assert.equal(restored.player.name, "小满");
  assert.equal(restored.player.petName, "阿否");
  assert.equal(restored.player.home.name, "上海");
  assert.equal(restored.player.decorations.head, "flower-crown");

  assert.throws(
    () => restored.updateProfile({ name: "", petName: "阿否" }, now + 1),
    (error) => error.code === "NAME_REQUIRED"
  );
  assert.throws(
    () => restored.updateHome({ name: "上海", latitude: 91, longitude: 121 }, now + 1),
    (error) => error.code === "HOME_COORDS_INVALID"
  );
});

test("单机版存档能容纳旧字段缺失的数据，并保留自定义小屋路线", () => {
  const now = 1_700_000_000_000;
  const old = new LocalGame({ config: CONFIG });
  old.load({
    version: 1,
    player: {
      name: "旧旅人",
      clovers: 8,
      garden: { ready: 2, lastGrowAt: now },
      postcards: [{ id: "old-card", destinationId: "kyoto", caption: "旧明信片", distanceKm: 1234, homeName: "成都" }]
    }
  });
  assert.equal(old.player.petName, "否姐");
  assert.equal(old.player.decorations.head, "");
  assert.equal(old.player.postcards[0].homeName, "成都");
  assert.equal(old.player.name, "旧旅人");

  const custom = createGame(() => 0.4, now);
  custom.player.clovers = 100;
  custom.updateHome({ name: "上海", latitude: 31.2304, longitude: 121.4737 }, now);
  custom.startTrip({ foodId: "riceball" }, now);
  const kyoto = CONFIG.destinations.find((item) => item.id === "kyoto");
  assert.equal(custom.player.trip.homeName, "上海");
  assert.equal(custom.player.trip.distanceKm, destinationDistanceKm(CONFIG, kyoto, { latitude: 31.2304, longitude: 121.4737 }));
});
