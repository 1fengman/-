/**
 * 单机版游戏规则。
 *
 * 这个文件只负责“规则和存档数据”，不碰 DOM、网络、计时器或服务器；
 * 因此同一份逻辑既可以在浏览器里跑，也可以在 node:test 里单独测试。
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FoujieEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const STORAGE_VERSION = 5;
  const EARTH_RADIUS_KM = 6371;
  const DEFAULT_HOME = { name: "新疆", region: "新疆 · 中国", latitude: 43.8256, longitude: 87.6168 };
  const DEFAULT_PLAYER_NAME = "旅人";
  const DEFAULT_PET_NAME = "否姐";
  const PLAYER_NAME_MAX = 16;
  const PET_NAME_MAX = 12;
  const HOME_NAME_MAX = 30;
  const DECORATION_SLOTS = ["back", "head", "neck"];
  const DEFAULT_CHARACTER_ID = "default";
  const DECORATION_TRANSFORM_DEFAULTS = Object.freeze({ x: 0, y: 0, scale: 1 });
  const DECORATION_TRANSFORM_LIMITS = Object.freeze({
    x: [-30, 30],
    y: [-30, 30],
    scale: [0.4, 2.2]
  });

  class LocalGameError extends Error {
    constructor(code, message) {
      super(message);
      this.name = "LocalGameError";
      this.code = code;
    }
  }

  function randomId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function haversineKm(a, b) {
    const lat1 = Number(a?.latitude);
    const lon1 = Number(a?.longitude);
    const lat2 = Number(b?.latitude);
    const lon2 = Number(b?.longitude);
    if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return 0;
    const toRadians = (value) => (value * Math.PI) / 180;
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);
    const h = Math.sin(dLat / 2) ** 2
      + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function destinationDistanceKm(config, destination, home = (config.travel || {}).home) {
    return Math.round(haversineKm(home, destination));
  }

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

  function textValue(value, fallback, maxLength) {
    const text = String(value ?? "").trim();
    if (!text) return fallback;
    return Array.from(text).slice(0, maxLength).join("");
  }

  function normalizeHome(home) {
    if (!home || typeof home !== "object") return null;
    const name = textValue(home.name, "", HOME_NAME_MAX);
    const latitude = Number(home.latitude);
    const longitude = Number(home.longitude);
    if (!name) return null;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
    return {
      name,
      latitude: Math.round(latitude * 10000) / 10000,
      longitude: Math.round(longitude * 10000) / 10000
    };
  }

  function normalizeDecorations(input) {
    const decorations = {};
    for (const slot of DECORATION_SLOTS) {
      decorations[slot] = typeof input?.[slot] === "string" ? input[slot] : "";
    }
    return decorations;
  }

  function normalizeDecorationTransform(input) {
    const source = input && typeof input === "object" ? input : {};
    const read = (key) => {
      const value = Number(source[key]);
      if (!Number.isFinite(value)) return DECORATION_TRANSFORM_DEFAULTS[key];
      const [minimum, maximum] = DECORATION_TRANSFORM_LIMITS[key];
      return Math.round(Math.max(minimum, Math.min(maximum, value)) * 100) / 100;
    };
    return {
      x: read("x"),
      y: read("y"),
      scale: read("scale")
    };
  }

  function normalizeDecorationTransforms(input) {
    const result = {};
    for (const slot of DECORATION_SLOTS) {
      const entries = {};
      const source = input && typeof input === "object" ? input[slot] : null;
      if (source && typeof source === "object") {
        for (const [itemId, value] of Object.entries(source)) {
          if (typeof itemId === "string" && itemId) entries[itemId] = normalizeDecorationTransform(value);
        }
      }
      result[slot] = entries;
    }
    return result;
  }

  function normalizeCharacterLook(input, fallback = null) {
    const source = input && typeof input === "object" ? input : {};
    const base = fallback && typeof fallback === "object" ? fallback : {};
    return {
      characterId: textValue(
        source.characterId,
        textValue(base.characterId, DEFAULT_CHARACTER_ID, 40),
        40
      ),
      decorations: normalizeDecorations(source.decorations || base.decorations),
      decorationTransforms: normalizeDecorationTransforms(source.decorationTransforms || base.decorationTransforms)
    };
  }

  class LocalGame {
    constructor({ config, random = Math.random } = {}) {
      if (!config) throw new Error("LocalGame 需要 config");
      this.config = config;
      this.random = random;
      this.foodById = new Map(config.foods.map((item) => [item.id, item]));
      this.charmById = new Map(config.charms.map((item) => [item.id, item]));
      this.destinationById = new Map(config.destinations.map((item) => [item.id, item]));
      this.player = this.#freshPlayer(Date.now());
    }

    #freshPlayer(now) {
      return {
        id: randomId(),
        name: DEFAULT_PLAYER_NAME,
        petName: DEFAULT_PET_NAME,
        petNameCustomized: false,
        clovers: this.config.game.startingClovers,
        garden: { ready: 3, lastGrowAt: now },
        trip: null,
        albums: {},
        souvenirs: {},
        postcards: [],
        stats: { trips: 0 },
        home: null,
        decorations: normalizeDecorations({}),
        decorationTransforms: normalizeDecorationTransforms({}),
        characterId: DEFAULT_CHARACTER_ID,
        createdAt: now,
        updatedAt: now
      };
    }

    load(raw) {
      if (!raw || typeof raw !== "object") return this.player;
      const source = raw.player && typeof raw.player === "object" ? raw.player : raw;
      const now = Date.now();
      const base = this.#freshPlayer(now);
      const petName = textValue(source.petName, DEFAULT_PET_NAME, PET_NAME_MAX);
      this.player = {
        ...base,
        id: typeof source.id === "string" && source.id ? source.id : base.id,
        name: textValue(source.name, DEFAULT_PLAYER_NAME, PLAYER_NAME_MAX),
        petName,
        petNameCustomized: typeof source.petNameCustomized === "boolean"
          ? source.petNameCustomized
          : petName !== DEFAULT_PET_NAME,
        clovers: Number.isFinite(Number(source.clovers)) ? Math.max(0, Math.floor(Number(source.clovers))) : base.clovers,
        garden: {
          ready: Number.isFinite(Number(source.garden?.ready)) ? Math.max(0, Math.min(this.config.game.gardenCapacity, Math.floor(Number(source.garden.ready)))) : 3,
          lastGrowAt: Number.isFinite(Number(source.garden?.lastGrowAt)) ? Number(source.garden.lastGrowAt) : now
        },
        trip: source.trip && typeof source.trip === "object" ? source.trip : null,
        albums: source.albums && typeof source.albums === "object" ? source.albums : {},
        souvenirs: source.souvenirs && typeof source.souvenirs === "object" ? source.souvenirs : {},
        postcards: Array.isArray(source.postcards)
          ? source.postcards.filter((card) => card && typeof card === "object" && card.id && card.destinationId)
            .sort((left, right) => Number(right.createdAt) - Number(left.createdAt))
          : [],
        stats: { trips: Number(source.stats?.trips) || 0 },
        home: normalizeHome(source.home),
        decorations: normalizeDecorations(source.decorations),
        decorationTransforms: normalizeDecorationTransforms(source.decorationTransforms),
        characterId: textValue(source.characterId, DEFAULT_CHARACTER_ID, 40),
        createdAt: Number(source.createdAt) || now,
        updatedAt: Number(source.updatedAt) || now
      };
      const currentLook = normalizeCharacterLook({
        characterId: this.player.characterId,
        decorations: this.player.decorations,
        decorationTransforms: this.player.decorationTransforms
      });
      this.player.postcards = this.player.postcards.map((card) => ({
        ...card,
        look: normalizeCharacterLook(card.look, currentLook)
      }));
      return this.player;
    }

    serialize() {
      return JSON.parse(JSON.stringify({
        version: STORAGE_VERSION,
        savedAt: Date.now(),
        player: this.player
      }));
    }

    get destination() {
      return this.destinationById;
    }

    homeOf(player = this.player) {
      if (player.home) return { ...player.home, region: "手动设置" };
      const home = this.config.travel?.home || DEFAULT_HOME;
      return {
        name: home.name || DEFAULT_HOME.name,
        region: home.region || DEFAULT_HOME.region,
        latitude: Number(home.latitude) || 0,
        longitude: Number(home.longitude) || 0
      };
    }

    updateProfile({ name, petName } = {}, now = Date.now()) {
      const player = this.player;
      if (name !== undefined) {
        const next = String(name ?? "").trim();
        if (!next) throw new LocalGameError("NAME_REQUIRED", "给自己留一个称呼吧。");
        if (Array.from(next).length > PLAYER_NAME_MAX) throw new LocalGameError("NAME_TOO_LONG", `你的称呼最多 ${PLAYER_NAME_MAX} 字。`);
        player.name = next;
      }
      if (petName !== undefined) {
        const next = String(petName ?? "").trim();
        if (!next) throw new LocalGameError("PET_NAME_REQUIRED", "给小屋主角起个名字吧。");
        if (Array.from(next).length > PET_NAME_MAX) throw new LocalGameError("PET_NAME_TOO_LONG", `主角名字最多 ${PET_NAME_MAX} 字。`);
        if (next !== player.petName) player.petNameCustomized = true;
        player.petName = next;
      }
      player.updatedAt = now;
      return player;
    }

    updateHome({ name, latitude, longitude } = {}, now = Date.now()) {
      const text = String(name ?? "").trim();
      if (!text) throw new LocalGameError("HOME_NAME_REQUIRED", "给小屋起个名字吧。");
      if (Array.from(text).length > HOME_NAME_MAX) throw new LocalGameError("HOME_NAME_TOO_LONG", `小屋地址名称最多 ${HOME_NAME_MAX} 字。`);
      const missing = (value) => value === "" || value === null || value === undefined;
      const lat = missing(latitude) ? NaN : Number(latitude);
      const lng = missing(longitude) ? NaN : Number(longitude);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) throw new LocalGameError("HOME_COORDS_INVALID", "纬度需要在 -90 到 90 之间。");
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) throw new LocalGameError("HOME_COORDS_INVALID", "经度需要在 -180 到 180 之间。");
      this.player.home = {
        name: text,
        latitude: Math.round(lat * 10000) / 10000,
        longitude: Math.round(lng * 10000) / 10000
      };
      this.player.updatedAt = now;
      return this.player;
    }

    setDecoration(slot, id, now = Date.now()) {
      if (!DECORATION_SLOTS.includes(slot)) throw new LocalGameError("BAD_DECORATION_SLOT", "没有这个装饰位置。");
      this.player.decorations[slot] = typeof id === "string" ? id : "";
      this.player.updatedAt = now;
      return this.player;
    }

    resetDecorations(now = Date.now()) {
      this.player.decorations = normalizeDecorations({});
      this.player.decorationTransforms = normalizeDecorationTransforms({});
      this.player.updatedAt = now;
      return this.player;
    }

    setCharacter(id, now = Date.now()) {
      const next = textValue(id, "", 40);
      if (!next) throw new LocalGameError("CHARACTER_REQUIRED", "先选一个立绘。");
      this.player.characterId = next;
      this.player.updatedAt = now;
      return this.player;
    }

    selectCharacter(id, defaultPetName = DEFAULT_PET_NAME, now = Date.now()) {
      const next = textValue(id, "", 40);
      if (!next) throw new LocalGameError("CHARACTER_REQUIRED", "先选一个立绘。");
      this.player.characterId = next;
      if (!this.player.petNameCustomized) {
        this.player.petName = textValue(defaultPetName, DEFAULT_PET_NAME, PET_NAME_MAX);
      }
      this.player.updatedAt = now;
      return this.player;
    }

    setDecorationTransform(slot, itemId, patch = {}, now = Date.now()) {
      if (!DECORATION_SLOTS.includes(slot)) throw new LocalGameError("BAD_DECORATION_SLOT", "没有这个装饰位置。");
      const id = typeof itemId === "string" ? itemId : "";
      if (!id) throw new LocalGameError("BAD_DECORATION_ITEM", "先选一个装饰，再调整位置。");
      const current = normalizeDecorationTransform(this.player.decorationTransforms[slot]?.[id]);
      const next = { ...current };
      for (const key of ["x", "y", "scale"]) {
        if (patch && patch[key] !== undefined && Number.isFinite(Number(patch[key]))) next[key] = Number(patch[key]);
      }
      this.player.decorationTransforms[slot][id] = normalizeDecorationTransform(next);
      this.player.updatedAt = now;
      return this.player;
    }

    resetDecorationTransform(slot, itemId, now = Date.now()) {
      if (!DECORATION_SLOTS.includes(slot)) throw new LocalGameError("BAD_DECORATION_SLOT", "没有这个装饰位置。");
      const id = typeof itemId === "string" ? itemId : "";
      if (id) delete this.player.decorationTransforms[slot][id];
      this.player.updatedAt = now;
      return this.player;
    }

    resetDecorationTransforms(now = Date.now()) {
      this.player.decorationTransforms = normalizeDecorationTransforms({});
      this.player.updatedAt = now;
      return this.player;
    }

    gardenSnapshot(now = Date.now()) {
      const garden = this.player.garden;
      const capacity = this.config.game.gardenCapacity;
      const regenMs = this.config.game.gardenRegenMs;
      const elapsed = Math.max(0, now - garden.lastGrowAt);
      const canGrow = Math.max(0, capacity - garden.ready);
      const grown = Math.min(canGrow, Math.floor(elapsed / regenMs));
      const ready = Math.min(capacity, garden.ready + grown);
      let nextInMs = 0;
      if (ready < capacity) {
        const leftover = elapsed - grown * regenMs;
        nextInMs = Math.max(0, regenMs - leftover);
      }
      return { ready, capacity, nextInMs, full: ready >= capacity };
    }

    #growGarden(now) {
      const garden = this.player.garden;
      const { gardenCapacity: capacity, gardenRegenMs: regenMs } = this.config.game;
      const elapsed = Math.max(0, now - garden.lastGrowAt);
      const space = Math.max(0, capacity - garden.ready);
      const grown = Math.min(space, Math.floor(elapsed / regenMs));
      if (grown > 0) {
        garden.ready += grown;
        garden.lastGrowAt += grown * regenMs;
        if (garden.ready >= capacity) garden.lastGrowAt = now;
      } else if (garden.ready >= capacity) {
        garden.lastGrowAt = now;
      }
      return garden;
    }

    collectGarden(now = Date.now()) {
      this.#growGarden(now);
      const collected = this.player.garden.ready;
      if (collected <= 0) return { collected: 0 };
      this.player.clovers += collected;
      this.player.garden.ready = 0;
      this.player.garden.lastGrowAt = now;
      this.player.updatedAt = now;
      return { collected };
    }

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

    #imagesOf(destination) {
      const images = Array.isArray(destination.images)
        ? destination.images.filter((item) => typeof item === "string" && item)
        : [];
      if (images.length) return images;
      return destination.scene ? [destination.scene] : [];
    }

    #pickImage(destination) {
      const images = this.#imagesOf(destination);
      if (images.length <= 1) return images[0] || destination.scene || "";
      return images[Math.floor(this.random() * images.length)];
    }

    startTrip({ foodId, charmId = null } = {}, now = Date.now()) {
      const player = this.player;
      this.#growGarden(now);
      if (player.trip) throw new LocalGameError("TRIP_ACTIVE", `${player.petName || "否姐"}还在路上，等她寄回明信片再出发吧。`);
      const food = this.foodById.get(foodId);
      if (!food) throw new LocalGameError("FOOD_REQUIRED", `请先为${player.petName || "否姐"}选一份干粮。`);
      const charm = charmId ? this.charmById.get(charmId) : null;
      if (charmId && !charm) throw new LocalGameError("CHARM_NOT_FOUND", "没有找到这件护身符。");
      const cost = food.cost + (charm ? charm.cost : 0);
      if (player.clovers < cost) throw new LocalGameError("NOT_ENOUGH_CLOVERS", `三叶草还差 ${cost - player.clovers} 株，去田里收一收吧。`);

      const destination = this.#pickDestination(charm?.rarityBonus || 0);
      const messageIndex = Math.floor(this.random() * destination.messages.length);
      const imageId = this.#pickImage(destination);
      const durationSec = randomTripDurationSeconds(this.config, this.random);
      const home = this.homeOf(player);
      const distanceKm = destinationDistanceKm(this.config, destination, home);
      player.clovers -= cost;
      player.stats.trips += 1;
      player.trip = {
        id: randomId(),
        foodId: food.id,
        charmId: charm?.id || null,
        destinationId: destination.id,
        messageIndex,
        imageId,
        startedAt: now,
        returnAt: now + durationSec * 1000,
        durationSec,
        distanceKm,
        homeName: home.name,
        rewardClovers: this.config.rarities[destination.rarity].cloverBonus + (this.random() < 0.35 ? 1 : 0)
      };
      player.updatedAt = now;
      return player.trip;
    }

    finishDueTrip(now = Date.now()) {
      const player = this.player;
      const trip = player.trip;
      if (!trip || trip.returnAt > now) return null;
      const destination = this.destinationById.get(trip.destinationId) || this.config.destinations[0];
      const souvenir = destination.souvenir;
      const message = destination.messages[trip.messageIndex] || destination.messages[0];
      const images = this.#imagesOf(destination);
      const imageId = typeof trip.imageId === "string" && images.includes(trip.imageId)
        ? trip.imageId
        : this.#pickImage(destination);
      const home = this.homeOf(player);
      const distanceKm = Number.isFinite(trip.distanceKm) ? trip.distanceKm : destinationDistanceKm(this.config, destination, home);
      const durationSec = Number.isFinite(trip.durationSec)
        ? trip.durationSec
        : Math.max(0, Math.round((trip.returnAt - trip.startedAt) / 1000));
      const isNewDestination = !player.albums[destination.id];
      const isNewSouvenir = !player.souvenirs[souvenir.id];
      player.albums[destination.id] = {
        count: (player.albums[destination.id]?.count || 0) + 1,
        firstAt: player.albums[destination.id]?.firstAt || trip.returnAt,
        lastAt: trip.returnAt
      };
      player.souvenirs[souvenir.id] = (player.souvenirs[souvenir.id] || 0) + 1;
      player.clovers += trip.rewardClovers;
      const card = {
        id: trip.id,
        destinationId: destination.id,
        imageId,
        caption: message,
        createdAt: trip.returnAt,
        startedAt: trip.startedAt,
        foodId: trip.foodId,
        charmId: trip.charmId,
        distanceKm,
        homeName: trip.homeName || home.name,
        durationSec,
        look: normalizeCharacterLook({
          characterId: player.characterId,
          decorations: player.decorations,
          decorationTransforms: player.decorationTransforms
        }),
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
      player.trip = null;
      player.updatedAt = now;
      return { player, card, isNewDestination, isNewSouvenir };
    }
  }

  return {
    LocalGame,
    LocalGameError,
    haversineKm,
    destinationDistanceKm,
    randomTripDurationSeconds,
    STORAGE_VERSION,
    DEFAULT_HOME,
    DEFAULT_PLAYER_NAME,
    DEFAULT_PET_NAME,
    PLAYER_NAME_MAX,
    PET_NAME_MAX,
    HOME_NAME_MAX,
    DECORATION_SLOTS,
    DEFAULT_CHARACTER_ID,
    DECORATION_TRANSFORM_DEFAULTS,
    DECORATION_TRANSFORM_LIMITS
  };
});
