/**
 * 旅行否姐 · 单机版浏览器端逻辑
 *
 * 没有服务器、没有登录、没有广场和好友。
 * 存档在浏览器的 localStorage 里，旅行、三叶草、手账和立绘装饰都在这台设备上完成。
 */
(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const view = $("#view");
  const bootScreen = $("#bootScreen");
  const packDialog = $("#packDialog");
  const packCard = $("#packCard");
  const returnDialog = $("#returnDialog");
  const returnCard = $("#returnCard");
  const installDialog = $("#installDialog");
  const installCard = $("#installCard");
  const profileDialog = $("#profileDialog");
  const profileCard = $("#profileCard");
  const toasts = $("#toasts");
  const cloverCount = $("#cloverCount");
  const profileButton = $("#profileButton");
  const profileLabel = $("#profileLabel");
  const installButton = $("#installButton");
  const soundToggle = $("#soundToggle");
  const soundIcon = $("#soundIcon");

  const config = window.FOUJIE_CONFIG;
  const Engine = window.FoujieEngine;
  const Decorations = window.FoujieDecorations;
  const Characters = window.FoujieCharacters;
  if (!config || !Engine || !window.Scenes || !Decorations || !Characters) {
    const bootCopy = $("#bootScreen .boot-copy p");
    if (bootCopy) bootCopy.textContent = "本机脚本没有加载完整，请重新打开页面。";
    return;
  }

  // 存档版本写在存档内部的 version 字段里；这个 key 保持稳定，
  // 后续只换静态文件、不走数据库也能继续读旧数据。
  const STORAGE_KEY = "foujie-single";
  const LEGACY_STORAGE_KEYS = ["foujie-single-v2"];
  const SEEN_KEY = "foujie-single-last-seen";
  const SOUND_KEY = "foujie-single-sound";
  const TABS = ["home", "garden", "decorate", "journal"];
  const edition = window.FOUJIE_EDITION || { key: "single", label: "单机版" };
  const ANDROID_APK_URL = "https://github.com/1fengman/-/releases/latest/download/travel-foujie-android.apk";
  const SPEECH_LINES = [
    "今天风很软，适合去很远的地方。",
    "小书包收好啦，随时可以出发。",
    "你听，窗外有火车经过的声音。",
    "明信片已经在路上了吗？",
    "去远方之前，要先吃一顿好吃的。",
    "没走过的小路，都值得好奇。"
  ];

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSet(key, value) {
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  const game = new Engine.LocalGame({ config });
  let loadWarning = "";
  let saved = safeGet(STORAGE_KEY);
  if (!saved) {
    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = safeGet(legacyKey);
      if (!legacy) continue;
      saved = legacy;
      safeSet(STORAGE_KEY, legacy);
      break;
    }
  }
  if (saved) {
    try {
      game.load(JSON.parse(saved));
    } catch {
      loadWarning = "本机存档读取失败，已经重新开始。";
    }
  }

  const state = {
    config,
    maps: { foods: new Map(), charms: new Map(), destinations: new Map(), souvenirs: new Map() },
    player: game.player,
    tab: "home",
    pack: { foodId: null, charmId: null, submitting: false },
    profileForm: { name: "", petName: "", homeName: "", latitude: "", longitude: "", busy: false, error: "" },
    currentReturnId: null,
    returnViewStale: false,
    lastSeenCardId: safeGet(SEEN_KEY) || null,
    soundEnabled: safeGet(SOUND_KEY) !== "off",
    lastRelativeUpdate: 0,
    storageWarningShown: false
  };

  let deferredInstallPrompt = null;
  let decorationPersistTimer = null;

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));
  }

  function now() {
    return Date.now();
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function pad2(number) {
    return String(number).padStart(2, "0");
  }

  function formatCountdown(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) return `${hours}:${pad2(minutes)}:${pad2(seconds)}`;
    return `${pad2(minutes)}:${pad2(seconds)}`;
  }

  function formatWait(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    return seconds <= 0 ? "马上就好" : `${seconds} 秒`;
  }

  function formatDate(timestamp) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
  }

  function dayCount(timestamp) {
    return Math.floor(Math.max(0, now() - timestamp) / 86400000) + 1;
  }

  function setConfig(nextConfig) {
    state.config = nextConfig;
    state.maps.foods = new Map(nextConfig.foods.map((item) => [item.id, item]));
    state.maps.charms = new Map(nextConfig.charms.map((item) => [item.id, item]));
    state.maps.destinations = new Map(nextConfig.destinations.map((item) => [item.id, item]));
    state.maps.souvenirs = new Map(nextConfig.destinations.map((item) => [item.souvenir.id, { ...item.souvenir, destination: item }]));
  }

  function destinationOf(destinationId) {
    return state.maps.destinations.get(destinationId) || state.config.destinations[0];
  }

  function rarityOf(destination) {
    return state.config.rarities[destination.rarity] || state.config.rarities.common;
  }

  function foodOf(foodId) {
    return state.maps.foods.get(foodId) || null;
  }

  function charmOf(charmId) {
    return charmId ? state.maps.charms.get(charmId) || null : null;
  }

  function petName() {
    return String(state.player?.petName || "").trim() || Engine.DEFAULT_PET_NAME;
  }

  function userName() {
    return String(state.player?.name || "").trim() || Engine.DEFAULT_PLAYER_NAME;
  }

  function homeOf() {
    return game.homeOf();
  }

  function destinationImages(destination) {
    const images = Array.isArray(destination.images)
      ? destination.images.filter((item) => typeof item === "string" && item)
      : [];
    if (images.length) return images;
    return destination.scene ? [destination.scene] : [];
  }

  function cardScene(card, destination) {
    const images = destinationImages(destination);
    if (card && card.imageId && images.includes(card.imageId)) return card.imageId;
    return images[0] || destination.scene || "lake";
  }

  function persistGame() {
    const savedOk = safeSet(STORAGE_KEY, JSON.stringify(game.serialize()));
    state.player = game.player;
    if (!savedOk && !state.storageWarningShown) {
      state.storageWarningShown = true;
      toast("浏览器不允许写入本地存档，刷新后会丢失进度。", "error");
    }
    return savedOk;
  }

  /* ---------------------------------------------------------------------- */
  /* 音效                                                                   */
  /* ---------------------------------------------------------------------- */

  const Sound = {
    enabled: true,
    context: null,
    patterns: {
      collect: [[523.25, 0, 0.16], [659.25, 0.08, 0.16], [783.99, 0.16, 0.28]],
      send: [[392, 0, 0.13], [523.25, 0.11, 0.13], [659.25, 0.22, 0.3]],
      return: [[523.25, 0, 0.2], [659.25, 0.14, 0.2], [783.99, 0.28, 0.22], [1046.5, 0.44, 0.45]],
      dress: [[440, 0, 0.13], [659.25, 0.1, 0.18], [880, 0.2, 0.24]],
      tap: [[660, 0, 0.06]],
      error: [[246.94, 0, 0.12], [196, 0.1, 0.2]]
    },
    play(kind) {
      if (!this.enabled) return;
      const pattern = this.patterns[kind];
      if (!pattern) return;
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        if (!this.context) this.context = new AudioContext();
        const context = this.context;
        if (context.state === "suspended") {
          context.resume().catch(() => {});
          return;
        }
        const startAt = context.currentTime + 0.025;
        for (const [frequency, delay, duration] of pattern) {
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = "sine";
          oscillator.frequency.setValueAtTime(frequency, startAt + delay);
          gain.gain.setValueAtTime(0.0001, startAt + delay);
          gain.gain.exponentialRampToValueAtTime(0.075, startAt + delay + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, startAt + delay + duration);
          oscillator.connect(gain);
          gain.connect(context.destination);
          oscillator.start(startAt + delay);
          oscillator.stop(startAt + delay + duration + 0.04);
        }
        Sound.updateButton?.();
      } catch {
        /* 浏览器不支持 Web Audio 也没关系 */
      }
    }
  };

  function updateSoundButton() {
    if (!soundIcon || !soundToggle) return;
    soundIcon.setAttribute("href", state.soundEnabled ? "#icon-volume" : "#icon-mute");
    soundToggle.setAttribute("aria-label", state.soundEnabled ? "关闭音效" : "开启音效");
    soundToggle.title = state.soundEnabled ? "音效已开启" : "音效已关闭";
    soundToggle.classList.toggle("is-muted", !state.soundEnabled);
  }

  Sound.updateButton = updateSoundButton;

  /* ---------------------------------------------------------------------- */
  /* 名称、小屋与立绘                                                       */
  /* ---------------------------------------------------------------------- */

  function homeSpeechLine() {
    const lines = [
      ...SPEECH_LINES,
      `欢迎回来，${userName()}。`
    ];
    const seed = (Math.floor(now() / (30 * 60 * 1000)) + (petName().length || 0)) % lines.length;
    return lines[seed];
  }

  function currentCharacter() {
    return Characters.byId(state.player?.characterId);
  }

  function decorationTransformOf(slot, look = state.player) {
    const itemId = look?.decorations?.[slot] || "";
    const saved = itemId ? look?.decorationTransforms?.[slot]?.[itemId] : null;
    return Decorations.normalizeTransform(saved);
  }

  function formatDecorationValue(key, value) {
    const number = Number(value) || 0;
    if (key === "scale") return `×${number.toFixed(2)}`;
    const text = Number.isInteger(number) ? String(number) : number.toFixed(1);
    return `${number > 0 ? "+" : ""}${text}%`;
  }

  function characterDollHTML(options = {}) {
    const variant = options.variant || "home";
    const lazy = options.lazy ? ' loading="lazy"' : "";
    const look = options.look && typeof options.look === "object" ? options.look : state.player;
    const decorations = look.decorations || {};
    const character = Characters.byId(look.characterId || state.player?.characterId);
    return `
      <div class="character-doll character-doll--${variant}">
        <div class="deco-layer deco-back">${Decorations.renderSlot(decorations, "back", decorationTransformOf("back", look))}</div>
        <img class="doll-img" src="${escapeHTML(character.image)}" alt="${escapeHTML(petName())}：${escapeHTML(character.alt)}" draggable="false"${lazy}>
        <div class="deco-layer deco-front">
          ${Decorations.renderSlot(decorations, "head", decorationTransformOf("head", look))}
          ${Decorations.renderSlot(decorations, "neck", decorationTransformOf("neck", look))}
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------------------- */
  /* 页面公共部分                                                           */
  /* ---------------------------------------------------------------------- */

  function updateHeader() {
    if (!state.player) return;
    if (cloverCount) cloverCount.textContent = String(state.player.clovers);
    if (profileLabel) profileLabel.textContent = userName();
    if (profileButton) {
      profileButton.setAttribute("aria-label", `本地设置和改名：当前称呼 ${userName()}`);
      profileButton.title = `本地设置：${userName()}`;
    }
  }

  function activateTabUI(tab) {
    $$(".tab").forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  function renderView(options = {}) {
    if (!state.player) return;
    state.returnViewStale = false;
    if (state.tab === "journal") view.innerHTML = renderJournal();
    else if (state.tab === "decorate") view.innerHTML = renderDecorate();
    else if (state.tab === "garden") view.innerHTML = renderGarden();
    else view.innerHTML = renderHome();
    if (options.animate) {
      view.classList.remove("view-enter");
      void view.offsetWidth;
      view.classList.add("view-enter");
      window.setTimeout(() => view.classList.remove("view-enter"), 520);
    }
    updateHeader();
    updateDynamicUI();
  }

  function switchTab(tab, options = {}) {
    if (!TABS.includes(tab)) return;
    state.tab = tab;
    activateTabUI(tab);
    renderView({ animate: options.animate !== false });
    if (options.scroll !== false) {
      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: options.animate !== false && !reduceMotion ? "smooth" : "auto" });
    }
  }

  function initialTab() {
    const hash = window.location.hash.replace("#", "");
    return TABS.includes(hash) ? hash : "home";
  }

  function isMobileLayout() {
    return Boolean(window.matchMedia && window.matchMedia("(max-width: 760px)").matches);
  }

  /* ---------------------------------------------------------------------- */
  /* 明信片与小屋页面                                                       */
  /* ---------------------------------------------------------------------- */

  function postcardHTML(card, options = {}) {
    const destination = destinationOf(card.destinationId);
    const rarity = rarityOf(destination);
    const className = options.className ? ` ${options.className}` : "";
    const createdAt = Number(card.createdAt) || now();
    const distanceKm = Number(card.distanceKm) || 0;
    return `
      <article class="postcard${className}" style="--rarity:${rarity.color}">
        <div class="pc-art">
          <div class="pc-scene">${window.Scenes.render(cardScene(card, destination))}</div>
          <span class="pc-char-shadow" aria-hidden="true"></span>
          ${characterDollHTML({ variant: "pc", lazy: true, look: card.look })}
          <div class="pc-location">
            <span class="pc-region">${escapeHTML(destination.region)}</span>
            <span class="pc-rarity">${escapeHTML(rarity.label)}</span>
          </div>
          <div class="pc-postmark" aria-hidden="true">
            <span>FOUJIE</span><b>POST</b><span>${formatDate(createdAt)}</span>
          </div>
        </div>
        <div class="pc-caption">
          <h3 class="pc-title">寄自 ${escapeHTML(destination.name)}</h3>
          <p class="pc-recipient">寄给 ${escapeHTML(userName())}</p>
          ${distanceKm > 0 ? `<p class="pc-route">${escapeHTML(card.homeName || homeOf().name)} → ${escapeHTML(destination.name)} · 约 ${Math.round(distanceKm)} km</p>` : ""}
          <p class="pc-message">${escapeHTML(card.caption)}</p>
          <div class="pc-sign">
            <span>—— ${escapeHTML(petName())}</span>
            <time datetime="${new Date(createdAt).toISOString()}">${formatDate(createdAt)}</time>
          </div>
        </div>
      </article>`;
  }

  function statCardsHTML(player) {
    const visited = Object.keys(player.albums || {}).length;
    const souvenirCount = Object.values(player.souvenirs || {}).reduce((sum, count) => sum + count, 0);
    return `
      <div class="stat-card">
        <span class="stat-icon"><svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></span>
        <span><strong>${player.stats.trips || 0}</strong><small>次出发</small></span>
      </div>
      <div class="stat-card">
        <span class="stat-icon"><svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg></span>
        <span><strong>${visited}<i>/${state.config.destinations.length}</i></strong><small>个目的地</small></span>
      </div>
      <div class="stat-card">
        <span class="stat-icon"><svg class="icon" aria-hidden="true"><use href="#icon-book"/></svg></span>
        <span><strong>${player.postcards.length}</strong><small>张明信片</small></span>
      </div>
      <div class="stat-card">
        <span class="stat-icon"><svg class="icon" aria-hidden="true"><use href="#icon-sparkle"/></svg></span>
        <span><strong>${souvenirCount}</strong><small>件纪念品</small></span>
      </div>`;
  }

  function suitcaseHTML() {
    return `
      <svg class="away-bag" viewBox="0 0 230 205" role="img" aria-label="${escapeHTML(petName())}的小行李箱">
        <ellipse cx="120" cy="184" rx="74" ry="12" fill="#5f4a36" opacity=".18"/>
        <path d="M86 48V30C86 19 93 12 104 12H140C151 12 158 19 158 30V48" fill="none" stroke="#8d5d3c" stroke-width="10" stroke-linecap="round"/>
        <rect x="55" y="44" width="126" height="125" rx="25" fill="#d89b62"/>
        <rect x="55" y="44" width="126" height="125" rx="25" fill="none" stroke="#ae7548" stroke-width="5"/>
        <path d="M74 68H162" stroke="#f4d3a4" stroke-width="5" stroke-linecap="round" opacity=".65"/>
        <rect x="104" y="88" width="28" height="38" rx="6" fill="#f0c990"/>
        <rect x="111" y="82" width="14" height="11" rx="4" fill="#a46b42"/>
        <path d="M55 128H181" stroke="#b37a4c" stroke-width="3" opacity=".65"/>
        <circle cx="86" cy="173" r="13" fill="#4e3d31"/>
        <circle cx="152" cy="173" r="13" fill="#4e3d31"/>
        <circle cx="86" cy="173" r="5" fill="#c9ad88"/>
        <circle cx="152" cy="173" r="5" fill="#c9ad88"/>
        <g transform="translate(174 38) rotate(12)">
          <rect x="0" y="0" width="38" height="50" rx="7" fill="#f7ead2" stroke="#d7b98f" stroke-width="2"/>
          <path d="M8 13H30M8 21H24" stroke="#c3a27a" stroke-width="3" stroke-linecap="round"/>
          <circle cx="19" cy="35" r="6" fill="#d77f5d"/>
        </g>
      </svg>`;
  }

  function characterStageHTML() {
    return `
      <div class="hero-character">
        <span class="character-shadow" aria-hidden="true"></span>
        ${characterDollHTML({ variant: "home" })}
        <div class="speech-bubble"><span>${escapeHTML(homeSpeechLine())}</span></div>
      </div>`;
  }

  function awayStageHTML() {
    const trip = state.player.trip;
    const food = foodOf(trip.foodId);
    const charm = charmOf(trip.charmId);
    return `
      <div class="away-scene">
        <div class="away-visual">
          ${suitcaseHTML()}
          <span class="away-plane" aria-hidden="true">
            <svg viewBox="0 0 48 40"><path d="M3 20L44 5 31 36 22 24Z" fill="#fbf1de"/><path d="M22 24L44 5 31 36Z" fill="#d8bf9e"/></svg>
          </span>
        </div>
        <div class="away-copy">
          <div class="away-note">
            <span class="away-note-eyebrow">TRAVEL NOTE</span>
            <p>${food ? `${food.emoji} 带了${escapeHTML(food.name)}，` : ""}我出发啦，目的地先保密。</p>
          </div>
          <div class="away-message">
            <span class="away-message-eyebrow">DESTINATION · ???</span>
            <p class="away-title">目的地还是个秘密</p>
            <p class="away-sub">${trip.distanceKm ? `这趟路程约 ${Number(trip.distanceKm)} km。` : ""}${charm ? `行囊里还装着${escapeHTML(charm.name)}。` : "这次是轻装出发。"}等她回来，明信片会告诉你答案。</p>
          </div>
        </div>
      </div>`;
  }

  function heroRibbonHTML() {
    const trip = state.player.trip;
    if (trip) {
      const food = foodOf(trip.foodId);
      const charm = charmOf(trip.charmId);
      return `
        <div class="ribbon-content ribbon-content--trip">
          <div class="trip-ribbon">
            <div class="trip-ribbon-head">
              <span class="ribbon-eyebrow">${escapeHTML(petName())}正在路上</span>
              <strong data-trip-countdown>${formatCountdown(trip.returnAt - now())}</strong>
            </div>
            <div class="trip-progress" role="progressbar" aria-label="旅行进度">
              <span data-trip-progress></span>
            </div>
            <p class="trip-ribbon-sub">
              <span>${food ? `${food.emoji} ${escapeHTML(food.name)}` : "小干粮"}</span>
              <span class="dot-sep">·</span>
              <span>${charm ? `${charm.emoji} ${escapeHTML(charm.name)}` : "轻装出发"}</span>
              ${trip.distanceKm ? `<span class="dot-sep">·</span><span>约 ${Number(trip.distanceKm)} km</span>` : ""}
            </p>
          </div>
          <button class="btn btn-cream btn-ribbon" type="button" data-tab="journal">
            翻翻手账 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>
          </button>
        </div>`;
    }
    return `
      <div class="ribbon-content">
        <div class="ribbon-copy">
          <span class="ribbon-eyebrow">今日待办</span>
          <p>给${escapeHTML(petName())}备好干粮和护身符，送她去远方看看。</p>
        </div>
        <button class="btn btn-primary btn-lg btn-ribbon" type="button" data-action="open-pack">
          收拾行囊 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>
        </button>
      </div>`;
  }

  function gardenPanelHTML() {
    const live = game.gardenSnapshot(now());
    const slots = Array.from({ length: live.capacity }, (_, index) =>
      `<span class="clover-slot${index < live.ready ? " is-ready" : ""}" data-clover-slot aria-hidden="true"><svg class="icon"><use href="#icon-clover"/></svg></span>`
    ).join("");
    return `
      <section class="panel garden-panel" aria-labelledby="gardenTitle">
        <header class="panel-head">
          <div>
            <span class="eyebrow">WINDOW GARDEN</span>
            <h2 id="gardenTitle">窗台三叶草田</h2>
          </div>
          <span class="garden-timer" data-garden-timer>${live.full ? "已长满" : `下一株 · ${formatWait(live.nextInMs)}`}</span>
        </header>
        <div class="garden-field" data-garden-field aria-hidden="true">${slots}</div>
        <div class="garden-meter">
          <span class="garden-meter-label">长势</span>
          <span class="garden-meter-track" aria-hidden="true"><i data-garden-meter style="width:${(live.ready / live.capacity) * 100}%"></i></span>
          <span class="garden-meter-count" data-garden-count>${live.ready} / ${live.capacity}</span>
        </div>
        <p class="garden-note">把等待，也种进土里。</p>
        <div class="garden-foot">
          <p>成熟的三叶草就是旅费，${live.capacity} 株封顶，每 ${Math.round(state.config.game.gardenRegenMs / 1000)} 秒长一株。关掉页面也会继续长。</p>
          <button class="btn btn-clover" type="button" data-action="collect-garden"${live.ready <= 0 ? " disabled" : ""}>
            <svg class="icon" aria-hidden="true"><use href="#icon-clover"/></svg>
            <span>收获 <b data-garden-ready>${live.ready}</b> 株</span>
          </button>
        </div>
      </section>`;
  }

  function latestPanelHTML() {
    const latest = state.player.postcards[0];
    if (!latest) {
      return `
        <section class="panel latest-panel latest-panel--empty" aria-labelledby="latestTitle">
          <span class="eyebrow">LATEST POSTCARD</span>
          <div class="latest-empty">
            <span class="latest-empty-icon"><svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg></span>
            <div>
              <h2 id="latestTitle">手账还在等第一张明信片</h2>
              <p>等${escapeHTML(petName())}第一次旅行回来，这里就会亮起来。</p>
            </div>
          </div>
        </section>`;
    }
    const destination = destinationOf(latest.destinationId);
    return `
      <section class="panel latest-panel" aria-labelledby="latestTitle">
        <div class="latest-art">
          <div class="latest-scene">${window.Scenes.render(cardScene(latest, destination))}</div>
          ${characterDollHTML({ variant: "latest", lazy: true, look: latest.look })}
        </div>
        <div class="latest-copy">
          <span class="eyebrow">LATEST POSTCARD</span>
          <h2 id="latestTitle">最近寄自 ${escapeHTML(destination.name)}</h2>
          <p>“${escapeHTML(latest.caption)}”</p>
          <button class="text-link" type="button" data-tab="journal">翻开旅行手账 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
        </div>
      </section>`;
  }

  function renderHome() {
    const trip = state.player.trip;
    return `
      <div class="home-page">
        <section class="home-layout">
          <section class="hero-card${trip ? " is-away" : ""}" aria-label="${escapeHTML(petName())}的小屋">
            <img class="hero-room" src="assets/room.svg" alt="" draggable="false">
            <div class="hero-shade" aria-hidden="true"></div>
            <div class="hero-status">
              <span class="status-chip${trip ? " is-away" : ""}"><i></i>${trip ? `${escapeHTML(petName())}在旅途中` : `${escapeHTML(petName())}在家`}</span>
              <span class="day-chip">相识的第 ${dayCount(state.player.createdAt)} 天</span>
              <button class="home-location-chip" type="button" data-action="open-profile" data-focus="home" aria-label="设置小屋地址" title="设置小屋地址">
                <svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg>
                <span>小屋在${escapeHTML(homeOf().name)}</span>
              </button>
            </div>
            ${trip ? awayStageHTML() : characterStageHTML()}
            <div class="hero-ribbon">${heroRibbonHTML()}</div>
          </section>
          <aside class="side-stack" aria-label="窗台与手账">
            ${gardenPanelHTML()}
            ${latestPanelHTML()}
          </aside>
        </section>
      </div>`;
  }

  function renderGarden() {
    return `
      <div class="garden-page">
        ${gardenPanelHTML()}
      </div>`;
  }

  function destinationStampHTML(destination) {
    const info = state.player.albums[destination.id];
    const visited = Boolean(info);
    const rarity = rarityOf(destination);
    return `
      <div class="dest-stamp${visited ? " is-visited" : ""}" style="--rarity:${rarity.color}" title="${visited ? `${escapeHTML(destination.name)} · ${escapeHTML(destination.region)}` : "还没有抵达这里"}">
        <div class="dest-thumb">${window.Scenes.render(destinationImages(destination)[0] || destination.scene || "lake")}</div>
        <div class="dest-meta">
          <span class="dest-rarity">${escapeHTML(rarity.label)}</span>
          <strong>${visited ? escapeHTML(destination.name) : "未抵达的远方"}</strong>
          <span>${visited ? `${escapeHTML(destination.region)} · 到访 ${info.count} 次` : "等一阵风，把你吹过去"}</span>
        </div>
      </div>`;
  }

  function emptyJournalHTML() {
    const traveling = Boolean(state.player.trip);
    return `
      <div class="empty-state">
        <span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-pin"/></svg></span>
        <h3>手账的第一页，还在等第一张明信片。</h3>
        <p>${traveling ? `${escapeHTML(petName())}已经出发了，目的地还是个秘密。等明信片寄回来，这一页就会被填满。` : `给${escapeHTML(petName())}带上干粮，送她去旅行。等她回来，这里就会多一张盖着邮戳的明信片。`}</p>
        ${traveling
          ? `<button class="btn btn-primary" type="button" data-tab="home">回小屋等一等 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>`
          : `<button class="btn btn-primary" type="button" data-action="open-pack">收拾行囊 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>`}
      </div>`;
  }

  function renderJournal() {
    const player = state.player;
    const postcards = player.postcards || [];
    const destinationStamps = state.config.destinations.map(destinationStampHTML).join("");
    const ownedSouvenirs = state.config.destinations
      .map((destination) => ({ destination, count: Number(player.souvenirs[destination.souvenir.id]) || 0 }))
      .filter((item) => item.count > 0);
    const souvenirTotal = ownedSouvenirs.reduce((sum, item) => sum + item.count, 0);
    const visitedCount = Object.keys(player.albums || {}).length;
    return `
      <div class="journal-page">
        <header class="page-head">
          <div class="page-head-copy">
            <span class="eyebrow">FOUJIE'S TRAVEL JOURNAL</span>
            <h1>旅行手账</h1>
            <p>把看过的世界，一页页收好。每一趟旅行都会变成一张明信片、一件小纪念品。</p>
          </div>
          <div class="stats-grid" aria-label="旅行统计">
            ${statCardsHTML(player)}
          </div>
        </header>

        <div class="journal-layout">
          <div class="journal-main">
            <div class="section-head">
              <h2>${escapeHTML(petName())}寄回的明信片</h2>
              <span class="count-pill">${postcards.length} 张</span>
            </div>
            ${postcards.length
              ? `<div class="postcard-grid">${postcards.map((card) => postcardHTML(card, { className: "postcard--journal" })).join("")}${postcards.length % 2 === 1 ? `
                  <div class="postcard-placeholder" aria-hidden="true">
                    <span class="placeholder-icon"><svg class="icon"><use href="#icon-arrow"/></svg></span>
                    <h3>下一页，留给更远的远方</h3>
                    <p>再送${escapeHTML(petName())}出发一次，这里就会多一张盖着邮戳的明信片。</p>
                  </div>` : ""}</div>`
              : emptyJournalHTML()}
          </div>
          <aside class="journal-side">
            <section class="panel collection-panel" aria-labelledby="collectionTitle">
              <header class="panel-head">
                <div>
                  <span class="eyebrow">DESTINATIONS</span>
                  <h2 id="collectionTitle">目的地图鉴</h2>
                </div>
                <span class="count-pill">${visitedCount}/${state.config.destinations.length}</span>
              </header>
              <div class="destination-grid">${destinationStamps}</div>
            </section>
            <section class="panel souvenir-panel" aria-labelledby="souvenirTitle">
              <header class="panel-head">
                <div>
                  <span class="eyebrow">LITTLE THINGS</span>
                  <h2 id="souvenirTitle">纪念品架</h2>
                </div>
                <span class="count-pill">${souvenirTotal} 件</span>
              </header>
              ${ownedSouvenirs.length
                ? `<div class="souvenir-grid">${ownedSouvenirs.map((item) => `
                    <div class="souvenir-chip">
                      <span class="souvenir-emoji" aria-hidden="true">${item.destination.souvenir.emoji}</span>
                      <span class="souvenir-copy"><strong>${escapeHTML(item.destination.souvenir.name)}</strong><small>${escapeHTML(item.destination.name)} · ×${item.count}</small></span>
                    </div>`).join("")}</div>`
                : `<div class="shelf-empty"><span aria-hidden="true">🪹</span><p>纪念品架还空着。<br>等${escapeHTML(petName())}带回第一件小东西。</p></div>`}
            </section>
          </aside>
        </div>
      </div>`;
  }

  /* ---------------------------------------------------------------------- */
  /* 立绘装饰页                                                             */
  /* ---------------------------------------------------------------------- */

  function characterChoiceHTML(character) {
    const selected = Characters.normalizeId(state.player.characterId) === character.id;
    return `
      <button class="character-option${selected ? " is-selected" : ""}" type="button" data-action="pick-character" data-id="${escapeHTML(character.id)}" aria-pressed="${selected}" title="${escapeHTML(character.name)}">
        <span class="character-option-art"><img src="${escapeHTML(character.image)}" alt=""></span>
        <span class="character-option-name">${escapeHTML(character.name)}</span>
      </button>`;
  }

  function decorationSliderHTML(slot, key, label, min, max, step, value) {
    return `
      <label class="deco-slider">
        <span>${label}</span>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-decoration-slider="${key}" data-slot="${slot}" aria-label="${label}">
        <output data-decoration-output="${key}" data-slot="${slot}">${formatDecorationValue(key, value)}</output>
      </label>`;
  }

  function decoSummaryHTML() {
    const picked = Decorations.summary(state.player.decorations);
    const character = currentCharacter();
    return `
      <span>立绘：${escapeHTML(character.name)}</span>
      ${picked.length ? picked.map((name) => `<span>${escapeHTML(name)}</span>`).join("") : "<span>清爽默认</span>"}`;
  }

  function decorateStageCopyHTML() {
    const picked = Decorations.summary(state.player.decorations);
    return `
      <strong>${escapeHTML(petName())}</strong>
      <span>${picked.length ? `当前搭配：${escapeHTML(picked.join(" · "))}` : "当前是清爽默认，没有额外装饰。"}</span>`;
  }

  function characterGroupHTML() {
    return `
      <section class="panel deco-group character-group" aria-labelledby="characterTitle">
        <div class="section-head">
          <h2 id="characterTitle">立绘库</h2>
          <p>换一套${escapeHTML(petName())}的立绘，小屋、旅行和明信片会一起换。</p>
        </div>
        <div class="character-grid" role="group" aria-label="立绘库">
          ${Characters.CHARACTERS.map(characterChoiceHTML).join("")}
        </div>
      </section>`;
  }

  function decoAdjustHTML(slot) {
    const transform = decorationTransformOf(slot);
    return `
      <div class="deco-adjust" data-decoration-adjust="${slot}">
        <div class="deco-adjust-head">
          <span>位置与大小</span>
          <button class="text-link" type="button" data-action="reset-decoration-transform" data-slot="${slot}">恢复默认</button>
        </div>
        ${decorationSliderHTML(slot, "x", "左右", -25, 25, 1, transform.x)}
        ${decorationSliderHTML(slot, "y", "上下", -25, 25, 1, transform.y)}
        ${decorationSliderHTML(slot, "scale", "大小", 0.5, 1.8, 0.05, transform.scale)}
      </div>`;
  }

  function decoGroupHTML(slot) {
    const group = Decorations.GROUPS[slot];
    if (!group) return "";
    const current = state.player.decorations[slot] || "";
    return `
      <section class="panel deco-group" data-deco-group="${slot}" aria-labelledby="deco-${slot}-title">
        <div class="section-head">
          <h2 id="deco-${slot}-title">${escapeHTML(group.title)}</h2>
          <p>${escapeHTML(group.hint)}</p>
        </div>
        <div class="deco-grid" role="group" aria-label="${escapeHTML(group.title)}">
          ${group.items.map((item) => {
            const selected = current === item.id;
            return `
              <button class="deco-option${selected ? " is-selected" : ""}" type="button" data-action="pick-decoration" data-slot="${slot}" data-id="${escapeHTML(item.id)}" aria-pressed="${selected}" title="${escapeHTML(item.name)}">
                <span class="deco-option-emoji" aria-hidden="true">${item.emoji}</span>
                <span class="deco-option-name">${escapeHTML(item.name)}</span>
              </button>`;
          }).join("")}
        </div>
        ${current ? decoAdjustHTML(slot) : ""}
      </section>`;
  }

  function renderDecorate() {
    return `
      <div class="decorate-page">
        <header class="page-head">
          <div class="page-head-copy">
            <span class="eyebrow">DRESS-UP</span>
            <h1>${escapeHTML(petName())}的立绘装饰</h1>
            <p>给主角挑一套立绘，再换头饰、颈饰和背饰。有装饰时可以拉动滑条微调位置与大小，装饰会自动保存在这台设备上，也会出现在新明信片里。</p>
            <div class="deco-summary" aria-label="当前搭配">
              ${decoSummaryHTML()}
            </div>
          </div>
        </header>
        <div class="decorate-layout">
          <section class="panel decorate-stage-panel" aria-label="${escapeHTML(petName())}的立绘预览">
            <div class="decorate-stage">
              ${characterDollHTML({ variant: "decorate" })}
            </div>
            <div class="decorate-stage-bar">
              <div class="decorate-stage-copy">
                ${decorateStageCopyHTML()}
              </div>
              <div class="decorate-actions">
                <button class="btn btn-ghost btn-sm" type="button" data-action="reset-decorations">清爽默认</button>
                <button class="btn btn-primary btn-sm" type="button" data-action="random-decorations">随机搭配</button>
              </div>
            </div>
          </section>
          <div class="deco-options">
            ${characterGroupHTML()}
            ${decoGroupHTML("head")}
            ${decoGroupHTML("neck")}
            ${decoGroupHTML("back")}
          </div>
        </div>
      </div>`;
  }

  function refreshDecorateSummary() {
    const summary = $(".deco-summary");
    if (summary) summary.innerHTML = decoSummaryHTML();
    const stageCopy = $(".decorate-stage-copy");
    if (stageCopy) stageCopy.innerHTML = decorateStageCopyHTML();
  }

  function refreshDecorationLayer(slot) {
    const doll = $(".decorate-stage .character-doll");
    if (!doll) return;
    const html = Decorations.renderSlot(state.player.decorations, slot, decorationTransformOf(slot));
    if (slot === "back") {
      const layer = $(".deco-back", doll);
      if (layer) layer.innerHTML = html;
      return;
    }
    const container = $(".deco-front", doll);
    if (!container) return;
    const existing = $(`.deco-svg--${slot}`, container);
    if (html) {
      if (existing) existing.outerHTML = html;
      else if (slot === "head") container.insertAdjacentHTML("afterbegin", html);
      else container.insertAdjacentHTML("beforeend", html);
    } else if (existing) {
      existing.remove();
    }
  }

  function refreshDecorationGroup(slot) {
    const group = $(`[data-deco-group="${slot}"]`);
    if (!group) return;
    const current = state.player.decorations[slot] || "";
    $$(".deco-option", group).forEach((button) => {
      const selected = button.dataset.id === current;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    const adjust = $(".deco-adjust", group);
    if (current) {
      if (adjust) adjust.outerHTML = decoAdjustHTML(slot);
      else group.insertAdjacentHTML("beforeend", decoAdjustHTML(slot));
    } else if (adjust) {
      adjust.remove();
    }
  }

  function refreshDecorations(slots) {
    for (const slot of slots) {
      refreshDecorationLayer(slot);
      refreshDecorationGroup(slot);
    }
    refreshDecorateSummary();
  }

  function refreshCharacterUI() {
    const character = currentCharacter();
    const img = $(".decorate-stage .doll-img");
    if (img) {
      img.src = character.image;
      img.alt = `${petName()}：${character.alt}`;
    }
    const selectedId = Characters.normalizeId(state.player.characterId);
    $$(".character-option").forEach((button) => {
      const selected = button.dataset.id === selectedId;
      button.classList.toggle("is-selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    const title = $(".decorate-page h1");
    if (title) title.textContent = `${petName()}的立绘装饰`;
    const characterHint = $(".character-group .section-head p");
    if (characterHint) characterHint.textContent = `换一套${petName()}的立绘，小屋、旅行和明信片会一起换。`;
    const stagePanel = $(".decorate-stage-panel");
    if (stagePanel) stagePanel.setAttribute("aria-label", `${petName()}的立绘预览`);
    refreshDecorateSummary();
  }

  /* ---------------------------------------------------------------------- */
  /* 行囊与出发                                                             */
  /* ---------------------------------------------------------------------- */

  function packTotal() {
    const food = foodOf(state.pack.foodId);
    if (!food) return null;
    const charm = charmOf(state.pack.charmId);
    return food.cost + (charm ? charm.cost : 0);
  }

  function ensurePackSelection() {
    const foods = state.config.foods;
    if (!foodOf(state.pack.foodId)) {
      state.pack.foodId = (foods.find((food) => food.cost <= state.player.clovers) || foods[0]).id;
    }
    if (state.pack.charmId && !charmOf(state.pack.charmId)) state.pack.charmId = null;
  }

  function foodChoiceHTML(food) {
    const selected = state.pack.foodId === food.id;
    return `
      <button class="choice-card food-choice${selected ? " is-selected" : ""}" type="button" data-action="pick-food" data-id="${escapeHTML(food.id)}" aria-pressed="${selected}">
        <span class="choice-emoji" aria-hidden="true">${food.emoji}</span>
        <span class="choice-top"><strong>${escapeHTML(food.name)}</strong>${selected ? '<span class="choice-check" aria-hidden="true">✓</span>' : ""}</span>
        <span class="choice-desc">${escapeHTML(food.desc)}</span>
        <span class="choice-meta">
          <span class="choice-cost"><svg class="icon" aria-hidden="true"><use href="#icon-clover"/></svg>${food.cost}</span>
        </span>
      </button>`;
  }

  function charmChoiceHTML(charm) {
    const selected = charm.id ? state.pack.charmId === charm.id : !state.pack.charmId;
    return `
      <button class="choice-card charm-choice${selected ? " is-selected" : ""}" type="button" data-action="pick-charm" data-id="${escapeHTML(charm.id || "")}" aria-pressed="${selected}">
        <span class="choice-emoji" aria-hidden="true">${charm.emoji}</span>
        <span class="choice-top"><strong>${escapeHTML(charm.name)}</strong>${selected ? '<span class="choice-check" aria-hidden="true">✓</span>' : ""}</span>
        <span class="choice-desc">${escapeHTML(charm.desc)}</span>
        <span class="choice-meta">
          <span>${charm.rarityBonus ? `稀有奇遇 +${charm.rarityBonus}` : "不加成"}</span>
          <span class="choice-cost"><svg class="icon" aria-hidden="true"><use href="#icon-clover"/></svg>${charm.cost || 0}</span>
        </span>
      </button>`;
  }

  function renderPackModal() {
    const foods = state.config.foods;
    const charms = state.config.charms;
    const total = packTotal();
    const shortfall = total === null ? 0 : Math.max(0, total - state.player.clovers);
    const canSend = total !== null && shortfall === 0 && !state.pack.submitting;
    const noAffordableFood = !foods.some((food) => food.cost <= state.player.clovers);
    const noCharm = { id: "", name: "轻装出发", emoji: "🍃", cost: 0, rarityBonus: 0, desc: "什么也不带，把方向交给风。" };

    packCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-pack" aria-label="关闭行囊">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="modal-head">
        <span class="eyebrow">PACK THE BAG</span>
        <h2 id="packTitle">给${escapeHTML(petName())}收拾行囊</h2>
        <p>每次出发，目的地和明信片都会随机，旅行时间从半小时到一天不等；干粮只作为旅费，护身符会把好运带向更稀有的远方。目的地会在她回来时揭晓。</p>
      </header>
      <div class="pack-balance">
        <span>现有旅费</span>
        <strong><svg class="icon" aria-hidden="true"><use href="#icon-clover"/></svg>${state.player.clovers} <small>株三叶草</small></strong>
      </div>
      <section class="pack-section" aria-labelledby="foodLabel">
        <div class="pack-section-head">
          <h3 id="foodLabel">干粮 <small>必选</small></h3>
          <span>只作为这趟旅行的旅费</span>
        </div>
        <div class="choice-grid food-grid">${foods.map(foodChoiceHTML).join("")}</div>
      </section>
      <section class="pack-section" aria-labelledby="charmLabel">
        <div class="pack-section-head">
          <h3 id="charmLabel">护身符 <small>可选</small></h3>
          <span>把概率推向稀有与梦境</span>
        </div>
        <div class="choice-grid charm-grid">${charmChoiceHTML(noCharm)}${charms.map(charmChoiceHTML).join("")}</div>
      </section>
      <footer class="pack-foot">
        <div class="pack-total">
          <span class="pack-total-label">本次旅费</span>
          <strong>${total === null ? "—" : total}<small> 株</small></strong>
          ${shortfall > 0
            ? `<p class="pack-short">还差 ${shortfall} 株，<button class="text-link" type="button" data-action="close-pack-to-home">去窗台收三叶草</button></p>`
            : `<p class="pack-note">出发后还剩 ${state.player.clovers - (total || 0)} 株${noAffordableFood ? "，先收一些再出发吧。" : ""}</p>`}
        </div>
        <button class="btn btn-primary btn-lg pack-submit" type="button" data-action="start-trip"${canSend ? "" : " disabled"}>
          ${state.pack.submitting ? "正在系好鞋带…" : `送${escapeHTML(petName())}出发 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>`}
        </button>
      </footer>`;
  }

  function openPack() {
    if (state.player.trip) {
      toast(`${petName()}还在路上，等她寄回明信片再准备下一趟吧。`);
      Sound.play("error");
      return;
    }
    ensurePackSelection();
    state.pack.submitting = false;
    renderPackModal();
    if (!packDialog.open) packDialog.showModal();
    Sound.play("tap");
  }

  function closePackAndGoHome() {
    if (packDialog.open) packDialog.close();
    switchTab("home");
    window.setTimeout(() => {
      const gardenButton = $('[data-action="collect-garden"]');
      if (gardenButton && !gardenButton.disabled) gardenButton.focus({ preventScroll: true });
    }, 350);
  }

  function startTrip() {
    if (state.pack.submitting) return;
    const food = foodOf(state.pack.foodId);
    const charm = charmOf(state.pack.charmId);
    if (!food) {
      toast(`先为${petName()}选一份干粮。`, "error");
      return;
    }
    state.pack.submitting = true;
    renderPackModal();
    try {
      game.startTrip({ foodId: food.id, charmId: charm ? charm.id : null }, now());
      persistGame();
      state.pack.submitting = false;
      state.pack.charmId = null;
      if (packDialog.open) packDialog.close();
      updateHeader();
      renderView();
      Sound.play("send");
      toast(`${petName()}带着${food.emoji}${food.name}出发啦，目的地和明信片都是随机的。`);
    } catch (error) {
      state.pack.submitting = false;
      if (packDialog.open) renderPackModal();
      Sound.play("error");
      toast(error.message || "没能出发，请再试一次。", "error");
    }
  }

  function collectGarden() {
    const { collected } = game.collectGarden(now());
    if (collected > 0) {
      persistGame();
      updateHeader();
      renderView();
      Sound.play("collect");
      toast(`收获 ${collected} 株三叶草，${petName()}的旅费又多了一点。`);
    } else {
      toast("三叶草还没长好，再等一小会儿。");
    }
  }

  /* ---------------------------------------------------------------------- */
  /* 立绘装饰动作                                                           */
  /* ---------------------------------------------------------------------- */

  function pickDecoration(slot, id) {
    game.setDecoration(slot, id, now());
    persistGame();
    refreshDecorations([slot]);
    Sound.play("tap");
  }

  function randomDecorations() {
    for (const slot of ["head", "neck", "back"]) {
      const items = Decorations.SVG_ITEMS[slot] || [];
      if (!items.length) continue;
      const item = items[Math.floor(Math.random() * items.length)];
      game.setDecoration(slot, item.id, now());
    }
    persistGame();
    refreshDecorations(["back", "head", "neck"]);
    Sound.play("dress");
    const picked = Decorations.summary(game.player.decorations);
    toast(picked.length ? `换好了：${picked.join(" · ")}` : "搭配结果刚好是清爽默认。");
  }

  function resetDecorations() {
    game.resetDecorations(now());
    persistGame();
    refreshDecorations(["back", "head", "neck"]);
    Sound.play("tap");
    toast("已经换回清爽默认。");
  }

  function pickCharacter(id) {
    const next = Characters.normalizeId(id);
    const character = Characters.byId(next);
    game.selectCharacter(next, character.defaultPetName || Engine.DEFAULT_PET_NAME, now());
    persistGame();
    refreshCharacterUI();
    Sound.play("tap");
    toast(`已换上「${character.name}」的立绘。`);
  }

  function resetDecorationTransform(slot) {
    const itemId = state.player.decorations?.[slot] || "";
    if (!itemId) return;
    game.resetDecorationTransform(slot, itemId, now());
    persistGame();
    refreshDecorationLayer(slot);
    refreshDecorationGroup(slot);
    Sound.play("tap");
    toast("已经恢复默认位置和大小。");
  }

  function scheduleDecorationPersist() {
    if (decorationPersistTimer) window.clearTimeout(decorationPersistTimer);
    decorationPersistTimer = window.setTimeout(() => {
      decorationPersistTimer = null;
      persistGame();
    }, 140);
  }

  function flushDecorationPersist() {
    if (!decorationPersistTimer) return;
    window.clearTimeout(decorationPersistTimer);
    decorationPersistTimer = null;
    persistGame();
  }

  function updateDecorationPreview(slot) {
    const transform = decorationTransformOf(slot);
    $$(`[data-decoration-layer="${slot}"]`).forEach((layer) => {
      layer.style.transform = `translate(${transform.x}%, ${transform.y}%) scale(${transform.scale})`;
    });
  }

  function onDocumentInput(event) {
    const slider = event.target.closest("[data-decoration-slider]");
    if (!slider) return;
    const slot = slider.dataset.slot;
    const key = slider.dataset.decorationSlider;
    const itemId = state.player.decorations?.[slot] || "";
    if (!itemId || !["x", "y", "scale"].includes(key)) return;
    const value = Number(slider.value);
    if (!Number.isFinite(value)) return;
    game.setDecorationTransform(slot, itemId, { [key]: value }, now());
    const output = slider.closest(".deco-slider")?.querySelector("output");
    if (output) output.textContent = formatDecorationValue(key, value);
    updateDecorationPreview(slot);
    scheduleDecorationPersist();
  }

  function onDocumentChange(event) {
    if (!event.target.closest("[data-decoration-slider]")) return;
    flushDecorationPersist();
  }

  /* ---------------------------------------------------------------------- */
  /* 本地设置                                                               */
  /* ---------------------------------------------------------------------- */

  function readProfileInputs() {
    const nameInput = $("#profileNameInput", profileCard);
    const petInput = $("#petNameInput", profileCard);
    const homeInput = $("#homeNameInput", profileCard);
    const latInput = $("#homeLatInput", profileCard);
    const lngInput = $("#homeLngInput", profileCard);
    if (nameInput) state.profileForm.name = nameInput.value;
    if (petInput) state.profileForm.petName = petInput.value;
    if (homeInput) state.profileForm.homeName = homeInput.value;
    if (latInput) state.profileForm.latitude = latInput.value;
    if (lngInput) state.profileForm.longitude = lngInput.value;
  }

  function renderProfileDialog() {
    const form = state.profileForm;
    const current = homeOf();
    const defaults = state.config.travel.home;
    profileCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-profile" aria-label="关闭本地设置"${form.busy ? " disabled" : ""}>
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="modal-head home-head profile-head">
        <span class="eyebrow">LOCAL SETTINGS</span>
        <h2 id="profileTitle">本地设置</h2>
        <p>不需要登录。名字、小屋地址和所有旅行进度都只保存在这台设备的浏览器里。</p>
      </header>
      <section class="profile-section" aria-labelledby="profileNameTitle">
        <div class="profile-section-head">
          <h3 id="profileNameTitle">名字</h3>
          <span>随时可以改，会在本机生效</span>
        </div>
        <div class="profile-name-grid">
          <label class="home-field" for="profileNameInput">
            <span>你的称呼</span>
            <input id="profileNameInput" type="text" maxlength="${Engine.PLAYER_NAME_MAX}" value="${escapeHTML(form.name)}"${form.busy ? " disabled" : ""}>
            <small>最多 ${Engine.PLAYER_NAME_MAX} 字，会显示在右上角和明信片收件人处。</small>
          </label>
          <label class="home-field" for="petNameInput">
            <span>${escapeHTML(petName())}的名字</span>
            <input id="petNameInput" type="text" maxlength="${Engine.PET_NAME_MAX}" value="${escapeHTML(form.petName)}"${form.busy ? " disabled" : ""}>
            <small>最多 ${Engine.PET_NAME_MAX} 字，会用在旅行和明信片里。</small>
          </label>
        </div>
      </section>
      <section class="profile-section" aria-labelledby="profileHomeTitle">
        <div class="profile-section-head">
          <h3 id="profileHomeTitle">小屋地址</h3>
          <span>只影响明信片上的路线名称和距离</span>
        </div>
        <div class="home-current">
          <span>当前地址</span>
          <strong>${escapeHTML(current.name)}</strong>
          <small>${escapeHTML(current.region || "手动设置")}</small>
        </div>
        <label class="home-field" for="homeNameInput">
          <span>地址名称</span>
          <input id="homeNameInput" type="text" maxlength="${Engine.HOME_NAME_MAX}" value="${escapeHTML(form.homeName)}" placeholder="例如：新疆、成都、巴黎"${form.busy ? " disabled" : ""}>
        </label>
        <div class="home-coords">
          <label class="home-field" for="homeLatInput">
            <span>纬度</span>
            <input id="homeLatInput" type="number" inputmode="decimal" step="0.0001" min="-90" max="90" value="${escapeHTML(form.latitude)}"${form.busy ? " disabled" : ""}>
          </label>
          <label class="home-field" for="homeLngInput">
            <span>经度</span>
            <input id="homeLngInput" type="number" inputmode="decimal" step="0.0001" min="-180" max="180" value="${escapeHTML(form.longitude)}"${form.busy ? " disabled" : ""}>
          </label>
        </div>
        <p class="home-hint">默认是${escapeHTML(defaults.name)}（${escapeHTML(String(defaults.latitude))}, ${escapeHTML(String(defaults.longitude))}）。经纬度可以在地图软件里搜索地点后查看；旅行时长不受地址影响。</p>
      </section>
      <p class="auth-error" role="alert"${form.error ? "" : " hidden"}>${escapeHTML(form.error || "")}</p>
      <div class="home-actions">
        <button class="btn btn-cream btn-sm" type="button" data-action="fill-default-home"${form.busy ? " disabled" : ""}>填入${escapeHTML(defaults.name)}默认</button>
        <button class="btn btn-primary" type="button" data-action="save-profile"${form.busy ? " disabled" : ""}>${form.busy ? "正在保存…" : "保存设置"}</button>
      </div>
      <p class="profile-foot">当前版本：${escapeHTML(edition.label)} · 本机离线存档</p>`;
  }

  function openProfileDialog(focus) {
    const home = homeOf();
    state.profileForm = {
      name: userName(),
      petName: petName(),
      homeName: home.name || "",
      latitude: home.latitude ?? "",
      longitude: home.longitude ?? "",
      busy: false,
      error: ""
    };
    renderProfileDialog();
    if (!profileDialog.open) profileDialog.showModal();
    window.setTimeout(() => {
      const input = focus === "home" ? $("#homeNameInput", profileCard) : $("#profileNameInput", profileCard);
      if (input) input.focus({ preventScroll: true });
    }, 30);
  }

  function fillDefaultHome() {
    if (state.profileForm.busy) return;
    readProfileInputs();
    const defaults = state.config.travel.home;
    state.profileForm.homeName = defaults.name;
    state.profileForm.latitude = String(defaults.latitude);
    state.profileForm.longitude = String(defaults.longitude);
    state.profileForm.error = "";
    renderProfileDialog();
    toast(`已填入${defaults.name}坐标，点「保存设置」生效。`);
  }

  function saveProfileSettings() {
    if (state.profileForm.busy) return;
    readProfileInputs();
    const name = String(state.profileForm.name || "").trim();
    const nextPetName = String(state.profileForm.petName || "").trim();
    const homeName = String(state.profileForm.homeName || "").trim();
    const rawLat = String(state.profileForm.latitude || "").trim();
    const rawLng = String(state.profileForm.longitude || "").trim();
    state.profileForm.name = name;
    state.profileForm.petName = nextPetName;
    state.profileForm.homeName = homeName;
    state.profileForm.latitude = rawLat;
    state.profileForm.longitude = rawLng;
    state.profileForm.error = "";
    const fail = (message) => {
      state.profileForm.busy = false;
      state.profileForm.error = message;
      renderProfileDialog();
      Sound.play("error");
    };
    if (!name) return fail("给自己留一个称呼吧。");
    if (Array.from(name).length > Engine.PLAYER_NAME_MAX) return fail(`你的称呼最多 ${Engine.PLAYER_NAME_MAX} 字。`);
    if (!nextPetName) return fail("给小屋主角起个名字吧。");
    if (Array.from(nextPetName).length > Engine.PET_NAME_MAX) return fail(`主角名字最多 ${Engine.PET_NAME_MAX} 字。`);
    if (!homeName) return fail("给小屋起个名字吧。");
    if (Array.from(homeName).length > Engine.HOME_NAME_MAX) return fail(`小屋地址名称最多 ${Engine.HOME_NAME_MAX} 字。`);
    const latitude = Number(rawLat);
    const longitude = Number(rawLng);
    if (rawLat === "" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) return fail("纬度需要在 -90 到 90 之间。");
    if (rawLng === "" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return fail("经度需要在 -180 到 180 之间。");
    state.profileForm.busy = true;
    renderProfileDialog();
    try {
      game.updateProfile({ name, petName: nextPetName }, now());
      game.updateHome({ name: homeName, latitude, longitude }, now());
      persistGame();
      state.profileForm.busy = false;
      if (profileDialog.open) profileDialog.close();
      updateHeader();
      renderView();
      Sound.play("tap");
      toast("本地设置已保存。");
    } catch (error) {
      state.profileForm.busy = false;
      state.profileForm.error = error.message || "设置保存失败，请再试一次。";
      renderProfileDialog();
      Sound.play("error");
    }
  }

  /* ---------------------------------------------------------------------- */
  /* 归来明信片弹窗                                                         */
  /* ---------------------------------------------------------------------- */

  function markCardSeen(cardId) {
    if (!cardId) return;
    state.lastSeenCardId = cardId;
    safeSet(SEEN_KEY, cardId);
  }

  function showReturn(card) {
    if (!card || returnDialog.open) return;
    const destination = destinationOf(card.destinationId);
    const rewards = card.rewards || {};
    const souvenir = state.maps.souvenirs.get(rewards.souvenirId) || { ...destination.souvenir, destination };
    const newDestination = Boolean(rewards.isNewDestination);
    const newSouvenir = Boolean(rewards.isNewSouvenir);
    state.currentReturnId = card.id;
    returnCard.dataset.cardId = card.id;
    returnCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-return" aria-label="收进手账">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <div class="return-header">
        <span class="return-kicker"><i class="live-dot is-live"></i>叮咚 · ${escapeHTML(petName())}回家了</span>
        <h2 id="returnTitle">从${escapeHTML(destination.name)}寄回一张明信片</h2>
        <p>${escapeHTML(destination.blurb)}</p>
      </div>
      <div class="return-body">
        ${postcardHTML(card, { className: "postcard--return" })}
        <aside class="return-side">
          <div class="return-rewards">
            <span class="eyebrow">SHE BROUGHT BACK</span>
            <div class="reward-chip reward-clover">
              <span class="reward-icon" aria-hidden="true"><svg class="icon"><use href="#icon-clover"/></svg></span>
              <span><strong>+${Number(rewards.clovers) || 0}</strong> 株三叶草</span>
            </div>
            <div class="reward-chip">
              <span class="reward-icon" aria-hidden="true">${souvenir.emoji}</span>
              <span><strong>${escapeHTML(souvenir.name)}</strong><small>${newSouvenir ? "第一次收藏" : "收藏 +1"}</small></span>
            </div>
            ${newDestination ? `
              <div class="reward-chip reward-chip--stamp">
                <span class="reward-icon" aria-hidden="true"><svg class="icon"><use href="#icon-pin"/></svg></span>
                <span><strong>解锁新目的地</strong><small>${escapeHTML(destination.region)}</small></span>
              </div>` : ""}
          </div>
          <div class="return-actions">
            <button class="btn btn-primary" type="button" data-action="close-return">收进手账 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
            <button class="btn btn-ghost" type="button" data-action="return-to-journal">翻翻手账</button>
          </div>
          <p class="return-share">这张明信片已经收进本机手账，随时可以在手账里翻到它。</p>
        </aside>
      </div>`;
    returnDialog.showModal();
    Sound.play("return");
  }

  function reconcileReturns() {
    const latest = state.player.postcards?.[0];
    if (latest && latest.id !== state.lastSeenCardId && !returnDialog.open) showReturn(latest);
  }

  function settleDueTrip() {
    if (!state.player.trip || state.player.trip.returnAt > now()) return false;
    const arrival = game.finishDueTrip(now());
    if (!arrival) return false;
    persistGame();
    if (packDialog.open) packDialog.close();
    showReturn(arrival.card);
    if (returnDialog.open) {
      state.returnViewStale = true;
    } else {
      renderView();
    }
    return true;
  }

  /* ---------------------------------------------------------------------- */
  /* 动态更新                                                               */
  /* ---------------------------------------------------------------------- */

  function updateGardenUI() {
    if (!state.player) return;
    const live = game.gardenSnapshot(now());
    $$("[data-clover-slot]").forEach((slot, index) => slot.classList.toggle("is-ready", index < live.ready));
    $$("[data-garden-ready]").forEach((element) => { element.textContent = String(live.ready); });
    $$("[data-garden-timer]").forEach((element) => {
      element.textContent = live.full ? "已长满，等你来收" : `下一株 · ${formatWait(live.nextInMs)}`;
    });
    $$("[data-garden-meter]").forEach((element) => {
      element.style.width = `${(live.ready / live.capacity) * 100}%`;
    });
    $$("[data-garden-count]").forEach((element) => {
      element.textContent = `${live.ready} / ${live.capacity}`;
    });
    $$('[data-action="collect-garden"]').forEach((button) => {
      button.disabled = live.ready <= 0;
    });
  }

  function updateTripUI() {
    const trip = state.player.trip;
    if (!trip) return;
    const current = now();
    const remaining = Math.max(0, trip.returnAt - current);
    const total = Math.max(1, trip.returnAt - trip.startedAt);
    const progress = clamp(1 - remaining / total, 0, 1);
    $$("[data-trip-countdown]").forEach((element) => {
      element.textContent = remaining > 0 ? formatCountdown(remaining) : "就快到了";
    });
    $$("[data-trip-progress]").forEach((element) => {
      element.style.width = `${(progress * 100).toFixed(1)}%`;
    });
  }

  function updateDynamicUI() {
    if (!state.player) return;
    if (document.querySelector("dialog[open]")) return;
    updateGardenUI();
    updateTripUI();
  }

  function clockTick() {
    if (!state.player) return;
    if (settleDueTrip()) return;
    updateDynamicUI();
  }

  /* ---------------------------------------------------------------------- */
  /* 安装 App / Service Worker                                              */
  /* ---------------------------------------------------------------------- */

  function isNativeApp() {
    const capacitor = window.Capacitor;
    return Boolean(capacitor && typeof capacitor.isNativePlatform === "function" && capacitor.isNativePlatform());
  }

  function isStandaloneMode() {
    return isNativeApp()
      || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
      || window.navigator.standalone === true;
  }

  function isIOSDevice() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent)
      || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  }

  function isAndroidDevice() {
    return /android/i.test(window.navigator.userAgent);
  }

  function isWeChatBrowser() {
    return /micromessenger/i.test(window.navigator.userAgent);
  }

  function updateInstallButtonUI() {
    if (!installButton) return;
    installButton.hidden = isStandaloneMode();
    installButton.classList.toggle("is-ready", Boolean(deferredInstallPrompt));
    installButton.title = deferredInstallPrompt ? `立即安装「旅行否姐」` : `把${petName()}装成 App`;
  }

  function installStepHTML(number, title, description) {
    return `
      <li class="install-step">
        <span class="install-step-number" aria-hidden="true">${number}</span>
        <span class="install-step-copy"><strong>${title}</strong><span>${description}</span></span>
      </li>`;
  }

  function renderInstallDialog() {
    if (!installCard) return;
    const standalone = isStandaloneMode();
    const canInstall = Boolean(deferredInstallPrompt);
    const ios = isIOSDevice();
    const android = isAndroidDevice();
    const wechat = isWeChatBrowser();
    const secure = window.isSecureContext === true;
    const localFile = window.location.protocol === "file:";
    const shareIcon = '<svg class="icon install-inline-icon" aria-hidden="true"><use href="#icon-share"/></svg>';
    let body = "";
    if (standalone) {
      body = `
        <div class="install-done">
          <span class="install-done-mark" aria-hidden="true">✓</span>
          <div><strong>你现在正在 App 模式里</strong><p>这个页面已经以独立窗口运行，不需要再次安装。</p></div>
        </div>`;
    } else if (localFile) {
      body = `
        <div class="install-warning">
          <strong>当前是直接打开的文件</strong>
          <p>单机版可以离线玩，但浏览器的安装功能需要把文件夹托管到 HTTPS 静态站点，或用本机 localhost 打开。把电脑版或手机版文件夹上传到任意静态托管后，再点「安装 App」即可。</p>
        </div>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>`;
    } else if (ios) {
      body = `
        <p class="install-lead">${wechat
          ? "你现在在微信内置浏览器里。先点右上角「…」→「在浏览器中打开」，再按下面的步骤操作。"
          : "用 Safari 打开本页后，按下面三步把它添加到主屏幕。"}</p>
        <ol class="install-steps">
          ${installStepHTML(1, "用 Safari 打开本页", "如果现在不是 Safari，请先复制地址，换到 Safari 再打开。")}
          ${installStepHTML(2, "点底部的分享按钮", `找到屏幕下方这个 ${shareIcon} 方框带向上箭头的图标。`)}
          ${installStepHTML(3, "选择「添加到主屏幕」", "在菜单里向下滑，找到「添加到主屏幕」，再点右上角的「添加」。")}
        </ol>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="copy-url">复制当前地址</button>
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>
        <p class="install-note">如果菜单里没有「添加到主屏幕」，请确认使用的是 Safari，或者先换用 HTTPS 地址打开。</p>`;
    } else if (canInstall) {
      body = `
        <div class="install-badges">
          <span>独立主屏图标</span><span>全屏无地址栏</span><span>单机离线存档</span>
        </div>
        <div class="install-actions">
          <button class="btn btn-primary btn-lg" type="button" data-action="install-now">
            <svg class="icon" aria-hidden="true"><use href="#icon-install"/></svg>立即安装
          </button>
          <button class="btn btn-ghost" type="button" data-action="close-install">稍后再说</button>
        </div>
        <p class="install-note">安装完成后，主屏幕上会出现${escapeHTML(petName())}的三叶草图标。想卸载时，像普通 App 一样移除即可。也可以直接下载 Android 安装包：<a href="${ANDROID_APK_URL}" target="_blank" rel="noopener">下载 APK</a>。</p>`;
    } else if (android && !secure) {
      body = `
        <div class="install-warning">
          <strong>当前地址还不能作为独立 App 安装</strong>
          <p>Android 浏览器只有在 HTTPS（或本机 localhost）下才会开放真正的「安装应用」。把电脑版或手机版文件夹上传到静态托管后，再在 HTTPS 地址下点「安装 App」。</p>
        </div>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="copy-url">复制当前地址</button>
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>`;
    } else if (android) {
      body = `
        <p class="install-lead">浏览器还没有弹出安装提示，可以直接从菜单手动安装：</p>
        <ol class="install-steps">
          ${installStepHTML(1, "打开浏览器菜单", "点地址栏旁边或右上角的三点菜单。")}
          ${installStepHTML(2, "选择安装选项", "选择「安装应用」或「添加到主屏幕」。")}
          ${installStepHTML(3, "确认安装", `确认名称和图标后点「安装」，主屏幕上就会出现${escapeHTML(petName())}。`)}
        </ol>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>
        <p class="install-note">如果暂时没有看到安装选项，刷新页面等几秒后再点一次「安装 App」。也可以直接下载 Android 安装包：<a href="${ANDROID_APK_URL}" target="_blank" rel="noopener">下载 APK</a>。</p>`;
    } else if (!secure) {
      body = `
        <div class="install-warning">
          <strong>需要 HTTPS 或 localhost 才能安装成 App</strong>
          <p>当前页面不是安全上下文，浏览器不会开放完整的安装能力。要安装成独立应用，请把文件夹上传到 HTTPS 静态托管，或在本机用 <code>localhost</code> 打开。</p>
        </div>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="copy-url">复制当前地址</button>
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>`;
    } else {
      body = `
        <p class="install-lead">在电脑上也可以把${escapeHTML(petName())}装成一个独立的小窗口：</p>
        <ol class="install-steps">
          ${installStepHTML(1, "看地址栏右侧", "如果出现了安装图标（显示器带向下箭头），直接点它。")}
          ${installStepHTML(2, "或者打开浏览器菜单", "选择「安装旅行否姐…」或「安装应用」。")}
          ${installStepHTML(3, "确认安装", "安装后，桌面或启动台会出现旅行否姐的图标。")}
        </ol>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>
        <p class="install-note">安装后不需要网络也能打开小屋和手账；所有进度都在本机。</p>`;
    }
    installCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-install" aria-label="关闭安装说明">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="install-head">
        <span class="install-app-icon"><img src="assets/icons/icon-192.png" alt="" width="64" height="64"></span>
        <div>
          <span class="eyebrow">INSTALL THE APP</span>
          <h2 id="installTitle">把${escapeHTML(petName())}装成 App</h2>
          <p>从主屏幕直接打开，像独立的小软件一样全屏使用。单机存档，不联网也能继续旅行。</p>
        </div>
      </header>
      <div class="install-body">${body}</div>`;
  }

  function openInstallDialog() {
    if (!installDialog || !installCard) return;
    if (isStandaloneMode()) {
      toast(`你现在已经在 App 模式里使用旅行否姐（${edition.label}）了。`);
      return;
    }
    renderInstallDialog();
    if (!installDialog.open) installDialog.showModal();
  }

  async function installNow() {
    if (!deferredInstallPrompt) {
      renderInstallDialog();
      return;
    }
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      updateInstallButtonUI();
      if (choice && choice.outcome === "accepted") {
        Sound.play("send");
        toast(`正在把${petName()}装到设备上…`);
        if (installDialog.open) installDialog.close();
      } else {
        toast("好，稍后可以再点「安装 App」重试。");
        if (installDialog.open) renderInstallDialog();
      }
    } catch {
      updateInstallButtonUI();
      if (installDialog.open) renderInstallDialog();
      toast("安装提示没有弹出来，可以试试浏览器菜单里的安装选项。", "error");
    }
  }

  async function copyCurrentUrl() {
    const value = window.location.href;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        toast("地址已复制。");
        return;
      }
    } catch {
      /* 继续走下面的兼容方案 */
    }
    const temporary = document.createElement("textarea");
    temporary.value = value;
    temporary.setAttribute("readonly", "");
    temporary.style.position = "fixed";
    temporary.style.top = "-1000px";
    temporary.style.opacity = "0";
    document.body.appendChild(temporary);
    temporary.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    temporary.remove();
    if (copied) toast("地址已复制。");
    else toast("复制失败了，请手动复制地址栏里的链接。", "error");
  }

  function registerServiceWorker() {
    if (isNativeApp()) return;
    if (window.location.protocol === "file:") return;
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).catch(() => {
      /* 安装类功能失败不影响单机本体 */
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 弹窗、toast 与事件                                                     */
  /* ---------------------------------------------------------------------- */

  function toast(message, tone = "default") {
    if (!toasts || !message) return;
    const element = document.createElement("div");
    element.className = `toast${tone === "error" ? " toast--error" : ""}`;
    element.textContent = message;
    toasts.appendChild(element);
    while (toasts.children.length > 3) toasts.firstElementChild.remove();
    window.requestAnimationFrame(() => element.classList.add("is-in"));
    window.setTimeout(() => {
      element.classList.remove("is-in");
      window.setTimeout(() => element.remove(), 320);
    }, 3800);
  }

  function handleAction(action, target) {
    switch (action) {
      case "open-pack":
        openPack();
        break;
      case "close-pack":
        if (packDialog.open) packDialog.close();
        break;
      case "close-pack-to-home":
        closePackAndGoHome();
        break;
      case "pick-food":
        state.pack.foodId = target.dataset.id || null;
        Sound.play("tap");
        renderPackModal();
        break;
      case "pick-charm":
        state.pack.charmId = target.dataset.id || null;
        Sound.play("tap");
        renderPackModal();
        break;
      case "start-trip":
        startTrip();
        break;
      case "collect-garden":
        collectGarden();
        break;
      case "pick-decoration":
        pickDecoration(target.dataset.slot, target.dataset.id || "");
        break;
      case "random-decorations":
        randomDecorations();
        break;
      case "reset-decorations":
        resetDecorations();
        break;
      case "pick-character":
        pickCharacter(target.dataset.id || "");
        break;
      case "reset-decoration-transform":
        resetDecorationTransform(target.dataset.slot);
        break;
      case "open-profile":
        openProfileDialog(target.dataset.focus || "");
        break;
      case "close-profile":
        if (profileDialog.open) profileDialog.close();
        break;
      case "fill-default-home":
        fillDefaultHome();
        break;
      case "save-profile":
        saveProfileSettings();
        break;
      case "close-return":
        if (returnDialog.open) returnDialog.close();
        break;
      case "return-to-journal":
        if (returnDialog.open) returnDialog.close();
        switchTab("journal");
        break;
      case "open-install":
        openInstallDialog();
        break;
      case "close-install":
        if (installDialog.open) installDialog.close();
        break;
      case "install-now":
        installNow();
        break;
      case "copy-url":
        copyCurrentUrl();
        break;
      default:
        break;
    }
  }

  function onDocumentClick(event) {
    const tabTarget = event.target.closest("[data-tab]");
    if (tabTarget) {
      event.preventDefault();
      const tab = tabTarget.id === "cloverPill" && isMobileLayout() ? "garden" : tabTarget.dataset.tab;
      switchTab(tab);
      return;
    }
    const actionTarget = event.target.closest("[data-action]");
    if (!actionTarget) return;
    if (actionTarget.disabled) return;
    event.preventDefault();
    handleAction(actionTarget.dataset.action, actionTarget);
  }

  function wireStaticEvents() {
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("input", onDocumentInput);
    document.addEventListener("change", onDocumentChange);

    [packDialog, installDialog, profileDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });
    returnDialog.addEventListener("click", (event) => {
      if (event.target === returnDialog) returnDialog.close();
    });
    returnDialog.addEventListener("close", () => {
      markCardSeen(state.currentReturnId || returnCard.dataset.cardId);
      state.currentReturnId = null;
      if (state.returnViewStale) renderView();
    });

    soundToggle.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      Sound.enabled = state.soundEnabled;
      safeSet(SOUND_KEY, state.soundEnabled ? "on" : "off");
      updateSoundButton();
      if (state.soundEnabled) Sound.play("tap");
      toast(state.soundEnabled ? "音效已开启。" : "音效已关闭。");
    });

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButtonUI();
    });
    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      updateInstallButtonUI();
      toast("已安装到设备上。");
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      if (!settleDueTrip()) reconcileReturns();
      updateDynamicUI();
    });
    window.addEventListener("pagehide", () => {
      persistGame();
    });
  }

  function hideBootScreen() {
    if (!bootScreen) return;
    bootScreen.classList.add("is-hidden");
    window.setTimeout(() => {
      if (bootScreen.parentNode) bootScreen.remove();
    }, 700);
  }

  function init() {
    setConfig(config);
    state.tab = initialTab();
    Sound.enabled = state.soundEnabled;
    updateSoundButton();
    wireStaticEvents();
    document.title = `旅行否姐 · ${edition.label}`;
    activateTabUI(state.tab);
    renderView();
    persistGame();
    hideBootScreen();
    updateInstallButtonUI();
    if (settleDueTrip()) {
      // settleDueTrip 已经弹出了新明信片
    } else {
      reconcileReturns();
    }
    updateDynamicUI();
    registerServiceWorker();
    window.setInterval(clockTick, 250);
    if (loadWarning) toast(loadWarning, "error");
    if (!state.soundEnabled) updateSoundButton();
  }

  init();
})();
