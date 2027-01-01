/**
 * 旅行否姐 · 浏览器端逻辑
 *
 * 页面没有使用任何框架：状态集中在 state 里，event delegation 负责处理
 * 所有点击，SSE（EventSource）负责接收其他旅人和服务器的实时消息。
 */
(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const view = $("#view");
  const bootScreen = $("#bootScreen");
  const bootMessage = $("#bootMessage");
  const bootRetry = $("#bootRetry");
  const packDialog = $("#packDialog");
  const packCard = $("#packCard");
  const returnDialog = $("#returnDialog");
  const returnCard = $("#returnCard");
  const toasts = $("#toasts");
  const onlinePill = $("#onlinePill");
  const onlineText = $("#onlineText");
  const liveDot = $("#liveDot");
  const cloverCount = $("#cloverCount");
  const installButton = $("#installButton");
  const installDialog = $("#installDialog");
  const installCard = $("#installCard");
  const photoFileInput = $("#photoFileInput");
  const photoDialog = $("#photoDialog");
  const photoUploadCard = $("#photoUploadCard");
  const homeDialog = $("#homeDialog");
  const homeCard = $("#homeCard");
  const accountButton = $("#accountButton");
  const accountLabel = $("#accountLabel");
  const accountDialog = $("#accountDialog");
  const accountCard = $("#accountCard");
  const soundToggle = $("#soundToggle");
  const soundIcon = $("#soundIcon");

  const STORAGE_PLAYER = "foujie-player-id";
  const STORAGE_SEEN_CARD = "foujie-last-seen-card";
  const STORAGE_SOUND = "foujie-sound";
  const TABS = ["home", "journal", "plaza", "friends"];
  const ARRIVAL_CHECK_COOLDOWN = 5000;
  const SPEECH_LINES = [
    "今天风很软，适合去很远的地方。",
    "小书包收好啦，随时可以出发。",
    "你听，窗外有火车经过的声音。",
    "明信片已经在路上了吗？",
    "去远方之前，要先吃一顿好吃的。",
    "没走过的小路，都值得好奇。"
  ];
  const AVATAR_COLORS = ["#c87a58", "#5f8e7d", "#c39a4a", "#6e86a8", "#b0738e", "#7e955b"];

  const state = {
    guestId: null,
    playerId: null,
    account: null,
    auth: { mode: "login", busy: false, username: "", error: "" },
    config: null,
    maps: { foods: new Map(), charms: new Map(), destinations: new Map(), souvenirs: new Map() },
    player: null,
    wall: [],
    wallLoaded: false,
    wallLoading: false,
    wallError: null,
    wallBuffer: [],
    friends: [],
    friendsLoaded: false,
    friendsLoading: false,
    friendsError: null,
    friendAddBusy: false,
    friendAddError: null,
    friendAddCode: "",
    friendVisit: null,
    photosCount: 0,
    tab: "home",
    online: 0,
    connection: "connecting",
    serverOffset: 0,
    lastSeenCardId: null,
    pack: { foodId: null, charmId: null, submitting: false },
    photoUpload: { dataUrl: null, preview: "", caption: "", busy: false, error: "" },
    homeForm: { name: "", latitude: "", longitude: "", busy: false, error: "" },
    soundEnabled: true,
    currentReturnId: null,
    booted: false
  };

  const pending = new Set();
  let eventSource = null;
  let refreshing = null;
  let tickTimer = null;
  let lastRelativeUpdate = 0;
  let lastReconnectAttempt = 0;
  let arrivalCheck = { tripId: null, at: 0 };
  let eventSourceEverConnected = false;
  let deferredInstallPrompt = null;
  let bootLoading = false;
  let authChannel = null;

  /* ------------------------------------------------------------------ */
  /* 基础工具                                                            */
  /* ------------------------------------------------------------------ */

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));
  }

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
    } catch {
      /* 隐私模式下 localStorage 可能不可用，忽略即可 */
    }
  }

  function newGuestId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `traveller-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function getGuestId() {
    let id = safeGet(STORAGE_PLAYER);
    if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
      id = newGuestId();
      safeSet(STORAGE_PLAYER, id);
    }
    return id;
  }

  function rotateGuestId() {
    const id = newGuestId();
    safeSet(STORAGE_PLAYER, id);
    state.guestId = id;
    return id;
  }

  function normalizeFriendCode(value) {
    return String(value || "").normalize("NFKC").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function isValidFriendCode(value) {
    return /^[A-HJ-NP-Z2-9]{6}$/.test(normalizeFriendCode(value));
  }

  function formatFriendCode(value) {
    const code = normalizeFriendCode(value);
    return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
  }

  function now() {
    return Date.now() + state.serverOffset;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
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

  function formatRelative(timestamp) {
    const difference = Math.max(0, now() - timestamp);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;
    if (difference < minute) return "刚刚";
    if (difference < hour) return `${Math.floor(difference / minute)} 分钟前`;
    if (difference < day) return `${Math.floor(difference / hour)} 小时前`;
    if (difference < day * 7) return `${Math.floor(difference / day)} 天前`;
    return formatDate(timestamp);
  }

  function dayCount(timestamp) {
    return Math.floor(Math.max(0, now() - timestamp) / 86400000) + 1;
  }

  function firstCharacter(text) {
    return Array.from(String(text || "旅"))[0] || "旅";
  }

  function avatarColor(name) {
    let hash = 0;
    for (const character of String(name || "")) hash = (hash * 31 + character.codePointAt(0)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  /* ------------------------------------------------------------------ */
  /* 音效：用 Web Audio 即兴合成几个轻巧的小音符，不需要音频文件       */
  /* ------------------------------------------------------------------ */

  const Sound = {
    enabled: true,
    context: null,
    patterns: {
      collect: [[523.25, 0, 0.16], [659.25, 0.08, 0.16], [783.99, 0.16, 0.28]],
      send: [[392, 0, 0.13], [523.25, 0.11, 0.13], [659.25, 0.22, 0.3]],
      return: [[523.25, 0, 0.2], [659.25, 0.14, 0.2], [783.99, 0.28, 0.22], [1046.5, 0.44, 0.45]],
      like: [[659.25, 0, 0.1], [880, 0.07, 0.16]],
      photo: [[523.25, 0, 0.12], [783.99, 0.08, 0.16], [1046.5, 0.18, 0.26]],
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
        /* 浏览器不支持 Web Audio 也没关系，不影响游戏 */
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

  /* ------------------------------------------------------------------ */
  /* 网络请求                                                            */
  /* ------------------------------------------------------------------ */

  class ApiError extends Error {
    constructor(message, status, code) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
    }
  }

  async function api(path, options = {}) {
    const method = options.method || "POST";
    const init = {
      method,
      cache: "no-store",
      headers: {}
    };
    if (method !== "GET" && method !== "HEAD") {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body || {});
    }
    let response;
    try {
      response = await fetch(path, init);
    } catch {
      throw new ApiError("网络好像断了，检查一下连接再试试。", 0, "NETWORK_ERROR");
    }
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      /* 服务器返回了非 JSON 响应 */
    }
    if (!response.ok) {
      const info = payload && payload.error ? payload.error : {};
      throw new ApiError(info.message || `请求没有成功（${response.status}）`, response.status, info.code);
    }
    return payload;
  }

  function fetchBootstrap() {
    return api(`/api/bootstrap?playerId=${encodeURIComponent(state.playerId)}`, { method: "GET" });
  }

  /* ------------------------------------------------------------------ */
  /* 数据读取与应用                                                      */
  /* ------------------------------------------------------------------ */

  function setConfig(config) {
    state.config = config;
    state.maps.foods = new Map(config.foods.map((item) => [item.id, item]));
    state.maps.charms = new Map(config.charms.map((item) => [item.id, item]));
    state.maps.destinations = new Map(config.destinations.map((item) => [item.id, item]));
    state.maps.souvenirs = new Map(config.destinations.map((item) => [item.souvenir.id, { ...item.souvenir, destination: item }]));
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

  function homeOf() {
    if (state.player && state.player.home) return state.player.home;
    return (state.config && state.config.travel && state.config.travel.home) || { name: "小屋" };
  }

  function applyPayload(payload) {
    if (!payload) return;
    if (payload.config) setConfig(payload.config);
    if (Object.prototype.hasOwnProperty.call(payload, "account")) {
      state.account = payload.account || null;
    }
    if (payload.player) {
      state.player = payload.player;
      state.playerId = payload.player.id;
    }
    if (typeof payload.photosCount === "number") state.photosCount = payload.photosCount;
    else if (Array.isArray(payload.photos)) state.photosCount = payload.photos.length;
    if (typeof payload.online === "number") state.online = payload.online;
    if (typeof payload.now === "number") state.serverOffset = payload.now - Date.now();
  }

  function computeGarden() {
    const garden = state.player.garden;
    const capacity = state.config.game.gardenCapacity;
    const regenMs = state.config.game.gardenRegenMs;
    const elapsed = Math.max(0, now() - garden.lastGrowAt);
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

  /* ------------------------------------------------------------------ */
  /* 页面头部与在线状态                                                  */
  /* ------------------------------------------------------------------ */

  function presenceCopy() {
    if (state.connection === "reconnecting") return "正在重新连接广场…";
    if (state.connection !== "online") return "正在寻找同行的旅人…";
    return state.online > 0 ? `此刻 ${state.online} 位旅人同游` : "广场暂时很安静";
  }

  function updatePresenceUI() {
    if (onlineText) onlineText.textContent = state.connection === "online" ? `在线 ${state.online}` : state.connection === "reconnecting" ? "重连中…" : "连接中";
    if (onlinePill) {
      onlinePill.classList.toggle("is-online", state.connection === "online");
      onlinePill.classList.toggle("is-reconnecting", state.connection === "reconnecting");
    }
    if (liveDot) liveDot.classList.toggle("is-live", state.connection === "online");
    const plazaOnline = $("#plazaOnline");
    if (plazaOnline) plazaOnline.textContent = presenceCopy();
    const plazaPresence = $("#plazaPresence");
    if (plazaPresence) plazaPresence.classList.toggle("is-offline", state.connection !== "online");
  }

  function updateHeader() {
    if (cloverCount) cloverCount.textContent = state.player ? String(state.player.clovers) : "0";
    updatePresenceUI();
    updateSoundButton();
    updateAccountUI();
  }

  function updateAccountUI() {
    if (!accountButton) return;
    const signedIn = Boolean(state.account);
    accountButton.classList.toggle("is-signed-in", signedIn);
    accountButton.setAttribute("aria-label", signedIn ? `账户：${state.account.username}` : "登录或创建账户");
    accountButton.title = signedIn ? `账户：${state.account.username}` : "登录 / 创建账户";
    if (accountLabel) accountLabel.textContent = signedIn ? state.account.username : "登录";
  }

  function setConnection(connection) {
    state.connection = connection;
    updatePresenceUI();
  }

  /* ------------------------------------------------------------------ */
  /* HTML 小组件                                                         */
  /* ------------------------------------------------------------------ */

  function postcardHTML(card, options = {}) {
    const destination = destinationOf(card.destinationId);
    const rarity = rarityOf(destination);
    const className = options.className ? ` ${options.className}` : "";
    const createdAt = Number(card.createdAt) || now();
    const photo = card.photo && card.photo.url ? card.photo : null;
    const distanceKm = Number(card.distanceKm) || 0;
    return `
      <article class="postcard${className}" style="--rarity:${rarity.color}">
        <div class="pc-art${photo ? " pc-art--photo" : ""}">
          ${photo
            ? `<img class="pc-photo" src="${escapeHTML(photo.url)}" alt="旅行明信片照片" loading="lazy" draggable="false">`
            : `<div class="pc-scene">${window.Scenes.render(destination.scene)}</div>`}
          <span class="pc-char-shadow" aria-hidden="true"></span>
          <img class="pc-character" src="/assets/1798634192713.png" alt="否姐" loading="lazy" draggable="false">
          <div class="pc-location">
            <span class="pc-region">${escapeHTML(destination.region)}</span>
            <span class="pc-rarity">${escapeHTML(rarity.label)}</span>
          </div>
          <div class="pc-postmark" aria-hidden="true">
            <span>FOUJIE</span><b>POST</b><span>${formatDate(createdAt)}</span>
          </div>
          ${photo ? `<span class="pc-photo-credit">照片 · ${escapeHTML(photo.by || "一位旅人")}</span>` : ""}
        </div>
        <div class="pc-caption">
          <h3 class="pc-title">寄自 ${escapeHTML(destination.name)}</h3>
          ${distanceKm > 0 ? `<p class="pc-route">${escapeHTML(card.homeName || homeOf().name)} → ${escapeHTML(destination.name)} · 约 ${Math.round(distanceKm)} km</p>` : ""}
          <p class="pc-message">${escapeHTML(card.caption)}</p>
          <div class="pc-sign">
            <span>—— 否姐</span>
            <time datetime="${new Date(createdAt).toISOString()}">${formatDate(createdAt)}</time>
          </div>
        </div>
      </article>`;
  }

  function likeButtonHTML(post) {
    const liked = Boolean(post.liked);
    const likes = Number(post.likes) || 0;
    return `
      <button class="like-btn${liked ? " is-liked" : ""}" type="button" data-action="like" data-post-id="${escapeHTML(post.id)}" aria-pressed="${liked}" aria-label="喜欢这张明信片">
        <svg class="icon" aria-hidden="true"><use href="#icon-heart${liked ? "-fill" : ""}"/></svg>
        <span data-like-count>${likes}</span>
      </button>`;
  }

  function wallCardHTML(post, options = {}) {
    const mine = Boolean(post.mine);
    const compact = options.compact ? " wall-card--compact" : "";
    const arriving = options.arriving ? " is-arriving" : "";
    const destination = destinationOf(post.destinationId);
    return `
      <article class="wall-card${compact}${arriving}" data-post-id="${escapeHTML(post.id)}" aria-label="${escapeHTML(post.author)} 从${escapeHTML(destination.name)}寄回的明信片">
        ${postcardHTML(post, { className: "postcard--wall" })}
        <div class="wall-meta">
          <span class="author${mine ? " is-mine" : ""}">
            <span class="avatar" style="background:${avatarColor(post.author)}" aria-hidden="true">${escapeHTML(firstCharacter(post.author))}</span>
            <span class="author-name">${escapeHTML(post.author)}</span>
            ${mine ? '<span class="author-tag">我的否姐</span>' : ""}
          </span>
          <span class="post-time" data-relative="${Number(post.createdAt) || now()}">${formatRelative(Number(post.createdAt) || now())}</span>
          ${likeButtonHTML(post)}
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

  /* ------------------------------------------------------------------ */
  /* 三个页面                                                            */
  /* ------------------------------------------------------------------ */

  function homeSpeechLine() {
    const player = state.player;
    const index = (Math.floor(now() / (30 * 60 * 1000)) + (player.name.length || 0)) % SPEECH_LINES.length;
    return SPEECH_LINES[index];
  }

  function suitcaseHTML() {
    return `
      <svg class="away-bag" viewBox="0 0 230 205" role="img" aria-label="否姐的小行李箱">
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
        <img class="character-img" src="/assets/1798634192713.png" alt="否姐：戴圆眼镜、穿蓝色格子衬衫的小小旅行家" draggable="false">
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
          <span class="speech-bubble speech-bubble--away"><span>${food ? `${food.emoji} 带了${escapeHTML(food.name)}，` : ""}我出发啦，目的地先保密。</span></span>
          <p class="away-title">目的地还是个秘密</p>
          <p class="away-sub">${trip.distanceKm ? `这趟路程约 ${Number(trip.distanceKm)} km。` : ""}${charm ? `行囊里还装着${escapeHTML(charm.name)}。` : "这次是轻装出发。"}等她回来，明信片会告诉你答案。</p>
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
              <span class="ribbon-eyebrow">否姐正在路上</span>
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
          <button class="btn btn-cream btn-ribbon" type="button" data-tab="plaza">
            逛逛广场 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>
          </button>
        </div>`;
    }
    return `
      <div class="ribbon-content">
        <div class="ribbon-copy">
          <span class="ribbon-eyebrow">今日待办</span>
          <p>给否姐备好干粮和护身符，送她去远方看看。</p>
        </div>
        <button class="btn btn-primary btn-lg btn-ribbon" type="button" data-action="open-pack">
          收拾行囊 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>
        </button>
      </div>`;
  }

  function gardenPanelHTML() {
    const live = computeGarden();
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
              <p>等否姐第一次旅行回来，这里就会亮起来。</p>
            </div>
          </div>
        </section>`;
    }
    const destination = destinationOf(latest.destinationId);
    return `
      <section class="panel latest-panel" aria-labelledby="latestTitle">
        <div class="latest-art">
          ${latest.photo && latest.photo.url
            ? `<img class="latest-photo" src="${escapeHTML(latest.photo.url)}" alt="最近一张明信片的照片" loading="lazy" draggable="false">`
            : `<div class="latest-scene">${window.Scenes.render(destination.scene)}</div>`}
          <img class="latest-character" src="/assets/1798634192713.png" alt="否姐" draggable="false" loading="lazy">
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
          <section class="hero-card${trip ? " is-away" : ""}" aria-label="否姐的小屋">
            <img class="hero-room" src="/assets/room.svg" alt="" draggable="false">
            <div class="hero-shade" aria-hidden="true"></div>
            <div class="hero-status">
              <span class="status-chip${trip ? " is-away" : ""}"><i></i>${trip ? "否姐在旅途中" : "否姐在家"}</span>
              <span class="day-chip">相识的第 ${dayCount(state.player.createdAt)} 天</span>
              <button class="home-location-chip" type="button" data-action="open-home-settings" aria-label="设置小屋地址" title="设置小屋地址">
                <svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg>
                <span>小屋在${escapeHTML(homeOf().name)}</span>
              </button>
            </div>
            <button class="hero-photo-button" type="button" data-action="open-photo-upload" aria-label="上传明信片照片和文字" title="上传明信片照片和文字">
              <svg class="icon" aria-hidden="true"><use href="#icon-camera"/></svg>
              <span>上传照片</span>
            </button>
            ${trip ? awayStageHTML() : characterStageHTML()}
            <div class="hero-ribbon">${heroRibbonHTML()}</div>
          </section>
          <aside class="side-stack" aria-label="窗台与手账">
            ${gardenPanelHTML()}
            ${latestPanelHTML()}
          </aside>
        </section>
        <section class="home-guide" aria-labelledby="guideTitle">
          <header class="guide-head">
            <span class="eyebrow">LITTLE TRAVEL NOTES</span>
            <h2 id="guideTitle">否姐的旅行，是这样出发的</h2>
          </header>
          <div class="guide-grid">
            <article class="guide-card">
              <span class="guide-icon" aria-hidden="true"><svg class="icon"><use href="#icon-clover"/></svg></span>
              <span class="guide-step">01 · 旅费</span>
              <h3>三叶草慢慢攒</h3>
              <p>窗台每 ${Math.round(state.config.game.gardenRegenMs / 1000)} 秒长一株，最多 ${state.config.game.gardenCapacity} 株；关掉页面也会继续长。收下来的就是否姐的旅费。</p>
            </article>
            <article class="guide-card">
              <span class="guide-icon" aria-hidden="true"><svg class="icon"><use href="#icon-pin"/></svg></span>
              <span class="guide-step">02 · 路程</span>
              <h3>半小时到一天，随缘出发</h3>
              <p>每次出发，目的地和明信片都会随机；旅行时间在半小时到一天之间。护身符只影响目的地的稀有度。</p>
            </article>
            <article class="guide-card">
              <span class="guide-icon" aria-hidden="true"><svg class="icon"><use href="#icon-sparkle"/></svg></span>
              <span class="guide-step">03 · 明信片</span>
              <h3>房间里的图文库</h3>
              <p>在房间左下角上传照片，并写下这张明信片的文字。每趟旅行会从图文库里随机抽一组，图和话会一一对应。</p>
            </article>
          </div>
        </section>
      </div>`;
  }

  function destinationStampHTML(destination) {
    const info = state.player.albums[destination.id];
    const visited = Boolean(info);
    const rarity = rarityOf(destination);
    return `
      <div class="dest-stamp${visited ? " is-visited" : ""}" style="--rarity:${rarity.color}" title="${visited ? `${escapeHTML(destination.name)} · ${escapeHTML(destination.region)}` : "还没有抵达这里"}">
        <div class="dest-thumb">${window.Scenes.render(destination.scene)}</div>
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
        <p>${traveling ? "否姐已经出发了，目的地还是个秘密。等明信片寄回来，这一页就会被填满。" : "给否姐带上干粮，送她去旅行。等她回来，这里就会多一张盖着邮戳的明信片。"}</p>
        ${traveling
          ? `<button class="btn btn-primary" type="button" data-tab="plaza">去广场等一等 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>`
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
              <h2>否姐寄回的明信片</h2>
              <span class="count-pill">${postcards.length} 张</span>
            </div>
            ${postcards.length
              ? `<div class="postcard-grid">${postcards.map((card) => postcardHTML(card, { className: "postcard--journal" })).join("")}${postcards.length % 2 === 1 ? `
                  <div class="postcard-placeholder" aria-hidden="true">
                    <span class="placeholder-icon"><svg class="icon"><use href="#icon-arrow"/></svg></span>
                    <h3>下一页，留给更远的远方</h3>
                    <p>再送否姐出发一次，这里就会多一张盖着邮戳的明信片。</p>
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
                : `<div class="shelf-empty"><span aria-hidden="true">🪹</span><p>纪念品架还空着。<br>等否姐带回第一件小东西。</p></div>`}
            </section>
          </aside>
        </div>
      </div>`;
  }

  function renderPlaza() {
    const cards = state.wall.map((post) => wallCardHTML(post)).join("");
    const isOnline = state.connection === "online";
    let content = "";
    if (!state.wallLoaded) {
      if (state.wallError) {
        content = `
          <div class="empty-state">
            <span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-plaza"/></svg></span>
            <h3>广场的门暂时没有打开。</h3>
            <p>${escapeHTML(state.wallError)}</p>
            <button class="btn btn-primary" type="button" data-action="retry-wall">再试一次 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
          </div>`;
      } else {
        content = `
          <div class="plaza-wait" role="status">
            <span class="plaza-wait-icon" aria-hidden="true"><svg class="icon"><use href="#icon-plaza"/></svg></span>
            <p>正在打开广场的门…</p>
          </div>`;
      }
    } else if (state.wall.length) {
      content = `<div class="wall-columns" id="wallColumns">${cards}</div>`;
    } else {
      content = `<div class="empty-state"><span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-plaza"/></svg></span><h3>广场上还很安静。</h3><p>等第一张明信片从远方飞来。</p></div>`;
    }
    return `
      <div class="plaza-page">
        <header class="page-head plaza-head">
          <div class="page-head-copy">
            <span class="eyebrow">THE TRAVELERS' PLAZA</span>
            <h1>旅人广场</h1>
            <p>否姐寄回的每一张明信片都会自动分享到这里。此刻，有人正在世界的某个角落，替你多看了一眼神。</p>
          </div>
          <div class="plaza-presence" id="plazaPresence">
            <span class="plaza-presence-icon"><svg class="icon" aria-hidden="true"><use href="#icon-plaza"/></svg></span>
            <div>
              <strong id="plazaOnline">${presenceCopy()}</strong>
              <span><i class="live-dot${isOnline ? " is-live" : ""}"></i>实时连接 · 新明信片会自动出现</span>
            </div>
          </div>
        </header>
        <div class="plaza-note">
          <svg class="icon" aria-hidden="true"><use href="#icon-sparkle"/></svg>
          <p>这里的明信片来自真实的旅行。给喜欢的远方点个心吧，下一张也许就会来自你的否姐。</p>
        </div>
        ${content}
      </div>`;
  }

  /* ------------------------------------------------------------------ */
  /* 好友与互访小屋                                                      */
  /* ------------------------------------------------------------------ */

  function friendStatusText(friend) {
    if (friend.status === "traveling") {
      const remaining = Math.max(0, Number(friend.returnAt || 0) - now());
      return remaining > 0 ? `正在旅行 · ${formatCountdown(remaining)} 后回来` : "就快回来了";
    }
    return "在家";
  }

  function friendCardHTML(friend) {
    const stats = friend.stats || {};
    const garden = friend.garden || { ready: 0, capacity: 0 };
    const code = normalizeFriendCode(friend.code);
    return `
      <article class="friend-card">
        <div class="friend-card-head">
          <span class="friend-avatar" style="background:${avatarColor(friend.name)}" aria-hidden="true">${escapeHTML(firstCharacter(friend.name))}</span>
          <div class="friend-card-name">
            <h3>${escapeHTML(friend.name || "一位旅人")}</h3>
            <p><i class="friend-online${friend.online ? " is-online" : ""}" aria-hidden="true"></i>${friend.online ? "在线" : "离线"} · ${escapeHTML(friendStatusText(friend))}</p>
          </div>
        </div>
        <div class="friend-card-stats">
          <span><b>${Number(stats.trips) || 0}</b> 次出发</span>
          <span><b>${Number(stats.postcards) || 0}</b> 张明信片</span>
          <span><b>${Number(garden.ready) || 0}</b> 株三叶草</span>
        </div>
        <div class="friend-card-foot">
          <span class="friend-code-pill">好友码 ${escapeHTML(formatFriendCode(code))}</span>
          <button class="btn btn-primary btn-sm" type="button" data-action="visit-friend" data-code="${escapeHTML(code)}" data-name="${escapeHTML(friend.name || "好友")}">拜访小屋 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
        </div>
      </article>`;
  }

  function renderFriends() {
    if (state.friendVisit) return renderFriendVisit();
    const ownCode = state.player.friendCode || "";
    const codeDisplay = formatFriendCode(ownCode) || "生成中…";
    const listReady = state.friendsLoaded;
    let listContent = "";
    if (!listReady) {
      if (state.friendsError) {
        listContent = `
          <div class="empty-state">
            <span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
            <h3>好友列表暂时没有打开。</h3>
            <p>${escapeHTML(state.friendsError)}</p>
            <button class="btn btn-primary" type="button" data-action="retry-friends">再试一次 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
          </div>`;
      } else {
        listContent = `
          <div class="plaza-wait" role="status">
            <span class="plaza-wait-icon" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
            <p>正在敲好友的门…</p>
          </div>`;
      }
    } else if (state.friends.length === 0) {
      listContent = `
        <div class="empty-state">
          <span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
          <h3>还没有可以串门的小屋。</h3>
          <p>把你的好友码发给朋友，也把朋友的好友码输入进来；添加成功后，双方就能互相拜访小屋。</p>
        </div>`;
    } else {
      listContent = `<div class="friends-grid">${state.friends.map(friendCardHTML).join("")}</div>`;
    }
    const guestNote = state.account
      ? ""
      : `<p class="friend-code-note friend-code-note--guest">你现在是游客身份。登录账户后，好友码和好友关系会跟着账户走，换设备也不会丢。<button class="text-link" type="button" data-action="open-account">去登录 / 创建账户 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button></p>`;
    return `
      <div class="friends-page">
        <header class="page-head friends-head">
          <div class="page-head-copy">
            <span class="eyebrow">FRIENDS' COTTAGES</span>
            <h1>好友小屋</h1>
            <p>输入好友码，互相串门。看看朋友窗台上的三叶草，也看看 TA 的否姐最近是否在家。</p>
          </div>
          <div class="plaza-presence friends-badge">
            <span class="plaza-presence-icon" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
            <div>
              <strong>${listReady ? `${state.friends.length} 位好友` : "好友小屋"}</strong>
              <span>拜访不消耗三叶草</span>
            </div>
          </div>
        </header>

        <div class="friends-intro-grid">
          <section class="friend-code-card" aria-labelledby="myFriendCodeTitle">
            <span class="eyebrow">YOUR FRIEND CODE</span>
            <div class="friend-code-row">
              <strong id="myFriendCodeTitle">${escapeHTML(codeDisplay)}</strong>
              <button class="btn btn-cream btn-sm" type="button" data-action="copy-friend-code">复制好友码</button>
            </div>
            <p>把好友码发给朋友。对方输入后，你们会出现在彼此的好友列表里，可以互相拜访小屋。</p>
            ${guestNote}
          </section>
          <section class="friend-add-card" aria-labelledby="addFriendTitle">
            <span class="eyebrow">ADD A FRIEND</span>
            <h2 id="addFriendTitle">输入好友码</h2>
            <form class="friend-add-form" data-friend-form novalidate>
              <div class="friend-add-row">
                <input id="friendCodeInput" name="friendCode" type="text" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="例如 ABC-DEF" value="${escapeHTML(formatFriendCode(state.friendAddCode) || state.friendAddCode)}" aria-label="好友码"${state.friendAddBusy ? " disabled" : ""}>
                <button class="btn btn-primary" type="submit"${state.friendAddBusy ? " disabled" : ""}>${state.friendAddBusy ? "正在添加…" : "添加好友"}</button>
              </div>
              <p class="auth-error friend-add-error" role="alert"${state.friendAddError ? "" : " hidden"}>${escapeHTML(state.friendAddError || "")}</p>
              <p class="friend-add-help">添加后双方自动成为好友，不需要对方确认；互相都能拜访小屋。</p>
            </form>
          </section>
        </div>

        <section class="friends-list-section" aria-labelledby="friendsListTitle">
          <header class="friends-list-head">
            <div>
              <span class="eyebrow">YOUR COTTAGES</span>
              <h2 id="friendsListTitle">可以串门的小屋</h2>
            </div>
            <button class="btn btn-ghost btn-sm" type="button" data-action="refresh-friends"${state.friendsLoading ? " disabled" : ""}>${state.friendsLoading ? "刷新中…" : "刷新列表"}</button>
          </header>
          ${listContent}
        </section>
      </div>`;
  }

  function friendVisitStageHTML(friend) {
    if (friend.status === "traveling") {
      const trip = friend.trip || {};
      const returnAt = Number(trip.returnAt || friend.returnAt) || 0;
      const remaining = Math.max(0, returnAt - now());
      return `
        <div class="away-scene">
          <div class="away-visual">
            ${suitcaseHTML()}
            <span class="away-plane" aria-hidden="true">
              <svg viewBox="0 0 48 40"><path d="M3 20L44 5 31 36 22 24Z" fill="#fbf1de"/><path d="M22 24L44 5 31 36Z" fill="#d8bf9e"/></svg>
            </span>
          </div>
          <div class="away-copy">
            <span class="speech-bubble speech-bubble--away"><span>${escapeHTML(friend.name)}的否姐正在远方旅行。</span></span>
            <p class="away-title">目的地还是个秘密</p>
            <p class="away-sub">
              ${trip.distanceKm ? `这趟路程约 ${Number(trip.distanceKm)} km。` : ""}
              ${remaining > 0 ? `预计 <span data-friend-trip-countdown="${returnAt}">${formatCountdown(remaining)}</span> 后回来。` : "就快回来了。"}
            </p>
          </div>
        </div>`;
    }
    return `
      <div class="hero-character">
        <span class="character-shadow" aria-hidden="true"></span>
        <img class="character-img" src="/assets/1798634192713.png" alt="${escapeHTML(friend.name)}的否姐" draggable="false">
        <div class="speech-bubble"><span>欢迎来串门呀，我是${escapeHTML(friend.name)}的否姐。</span></div>
      </div>`;
  }

  function friendGardenPanelHTML(friend) {
    const garden = friend.garden || { ready: 0, capacity: 0, regenMs: 0 };
    const capacity = Math.max(0, Number(garden.capacity) || 0);
    const ready = Math.min(capacity, Math.max(0, Number(garden.ready) || 0));
    const stats = friend.stats || {};
    const slots = Array.from({ length: capacity }, (_, index) =>
      `<span class="clover-slot${index < ready ? " is-ready" : ""}" aria-hidden="true"><svg class="icon"><use href="#icon-clover"/></svg></span>`
    ).join("");
    return `
      <section class="panel friend-garden-panel" aria-labelledby="friendGardenTitle">
        <header class="panel-head">
          <div>
            <span class="eyebrow">WINDOW GARDEN</span>
            <h2 id="friendGardenTitle">${escapeHTML(friend.name)}的窗台</h2>
          </div>
          <span class="garden-timer">${ready} / ${capacity}</span>
        </header>
        <div class="garden-field" aria-hidden="true">${slots}</div>
        <div class="garden-meter">
          <span class="garden-meter-label">长势</span>
          <span class="garden-meter-track" aria-hidden="true"><i style="width:${capacity ? (ready / capacity) * 100 : 0}%"></i></span>
          <span class="garden-meter-count">${ready} / ${capacity}</span>
        </div>
        <p class="garden-note">好友的三叶草田 · 只参观，不替 TA 收菜。</p>
        <div class="friend-stats">
          <div><strong>${Number(stats.trips) || 0}</strong><span>出发次数</span></div>
          <div><strong>${Number(stats.postcards) || 0}</strong><span>明信片</span></div>
          <div><strong>${Number(stats.destinations) || 0}</strong><span>去过的远方</span></div>
          <div><strong>${Number(stats.souvenirs) || 0}</strong><span>纪念品</span></div>
        </div>
      </section>`;
  }

  function friendLatestPanelHTML(friend) {
    const latest = friend.latestPostcard;
    if (!latest) {
      return `
        <section class="panel latest-panel latest-panel--empty friend-latest-panel" aria-labelledby="friendLatestTitle">
          <span class="eyebrow">LATEST POSTCARD</span>
          <div class="latest-empty">
            <span class="latest-empty-icon"><svg class="icon" aria-hidden="true"><use href="#icon-pin"/></svg></span>
            <div>
              <h2 id="friendLatestTitle">TA 的手账还没有明信片</h2>
              <p>等 TA 的否姐第一次旅行回来，小屋就会多一张来自远方的明信片。</p>
            </div>
          </div>
        </section>`;
    }
    const destination = destinationOf(latest.destinationId);
    return `
      <section class="panel latest-panel friend-latest-panel" aria-labelledby="friendLatestTitle">
        <div class="latest-art">
          ${latest.photo && latest.photo.url
            ? `<img class="latest-photo" src="${escapeHTML(latest.photo.url)}" alt="好友最近一张明信片的照片" loading="lazy" draggable="false">`
            : `<div class="latest-scene">${window.Scenes.render(destination.scene)}</div>`}
          <img class="latest-character" src="/assets/1798634192713.png" alt="" draggable="false" loading="lazy">
        </div>
        <div class="latest-copy">
          <span class="eyebrow">LATEST POSTCARD</span>
          <h2 id="friendLatestTitle">最近寄自 ${escapeHTML(destination.name)}</h2>
          <p>“${escapeHTML(latest.caption || "")}”</p>
          <time class="friend-latest-time" datetime="${new Date(Number(latest.createdAt) || now()).toISOString()}">${formatDate(Number(latest.createdAt) || now())}</time>
        </div>
      </section>`;
  }

  function renderFriendVisit() {
    const visit = state.friendVisit;
    const fallbackName = visit && (visit.name || "好友");
    if (!visit || !visit.data) {
      const title = `${fallbackName}的小屋`;
      const content = visit && visit.error
        ? `<div class="empty-state">
            <span class="empty-orbit" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
            <h3>今天没能进到小屋。</h3>
            <p>${escapeHTML(visit.error)}</p>
            <button class="btn btn-primary" type="button" data-action="retry-friend-visit">再试一次 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg></button>
          </div>`
        : `<div class="plaza-wait" role="status">
            <span class="plaza-wait-icon" aria-hidden="true"><svg class="icon"><use href="#icon-friends"/></svg></span>
            <p>正在推开${escapeHTML(fallbackName)}小屋的门…</p>
          </div>`;
      return `
        <div class="friends-page friend-visit-page">
          <header class="page-head friend-visit-head">
            <div class="page-head-copy">
              <span class="eyebrow">VISITING A COTTAGE</span>
              <h1>${escapeHTML(title)}</h1>
              <p>好友的小屋正在等你敲门。</p>
            </div>
            <div class="friend-visit-actions">
              <button class="btn btn-ghost btn-sm" type="button" data-action="close-friend-visit">返回好友列表</button>
            </div>
          </header>
          ${content}
        </div>`;
    }
    const friend = visit.data.friend;
    const name = friend.name || "好友";
    const since = visit.data.friendsSince
      ? `你们从 ${formatDate(visit.data.friendsSince)} 开始互相串门。`
      : "欢迎来串门，随便坐坐。";
    const away = friend.status === "traveling";
    return `
      <div class="friends-page friend-visit-page">
        <header class="page-head friend-visit-head">
          <div class="page-head-copy">
            <span class="eyebrow">VISITING A COTTAGE</span>
            <h1>${escapeHTML(name)}的小屋</h1>
            <p>${escapeHTML(since)} 好友码 · ${escapeHTML(formatFriendCode(friend.code))}</p>
          </div>
          <div class="friend-visit-actions">
            <button class="btn btn-ghost btn-sm" type="button" data-action="close-friend-visit">返回好友列表</button>
            <button class="btn btn-cream btn-sm" type="button" data-action="refresh-friend-visit">刷新状态</button>
          </div>
        </header>
        <section class="home-layout friend-visit-layout">
          <section class="hero-card${away ? " is-away" : ""}" aria-label="${escapeHTML(name)}的小屋">
            <img class="hero-room" src="/assets/room.svg" alt="" draggable="false">
            <div class="hero-shade" aria-hidden="true"></div>
            <div class="hero-status">
              <span class="status-chip${away ? " is-away" : ""}"><i></i>${away ? `${escapeHTML(name)}的否姐在旅途中` : `${escapeHTML(name)}的否姐在家`}</span>
              <span class="day-chip">${friend.online ? "此刻在线" : "串门中"}</span>
            </div>
            ${friendVisitStageHTML(friend)}
            <div class="hero-ribbon">
              <div class="ribbon-content">
                <div class="ribbon-copy">
                  <span class="ribbon-eyebrow">A FRIEND'S COTTAGE</span>
                  <p>${away ? "目的地先保密，等 TA 的明信片回来再揭晓。" : "小屋里的灯亮着，欢迎来坐坐。"}</p>
                </div>
                <span class="friend-ribbon-stamp">串门中</span>
              </div>
            </div>
          </section>
          <aside class="side-stack" aria-label="好友的窗台与明信片">
            ${friendGardenPanelHTML(friend)}
            ${friendLatestPanelHTML(friend)}
          </aside>
        </section>
      </div>`;
  }

  /* ------------------------------------------------------------------ */
  /* 视图切换与动态刷新                                                  */
  /* ------------------------------------------------------------------ */

  function activateTabUI(tab) {
    $$(".tab").forEach((button) => {
      const active = button.dataset.tab === tab;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
  }

  function setPlazaDot(visible) {
    $$("[data-plaza-dot]").forEach((dot) => { dot.hidden = !visible; });
  }

  function setFriendsDot(visible) {
    $$("[data-friends-dot]").forEach((dot) => { dot.hidden = !visible; });
  }

  function mergeWall(base = [], extra = []) {
    const merged = [...extra, ...base]
      .filter((post) => post && post.id)
      .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const seen = new Set();
    const limit = Number(state.config && state.config.game && state.config.game.wallLimit) || 60;
    const result = [];
    for (const post of merged) {
      if (seen.has(post.id)) continue;
      seen.add(post.id);
      result.push(post);
      if (result.length >= limit) break;
    }
    return result;
  }

  /**
   * 广场数据是懒加载的：只有点进「广场」标签时才请求 /api/wall，
   * 首页和手账都不再放广场预览。
   */
  async function loadWall(options = {}) {
    if ((state.wallLoaded && !options.force) || state.wallLoading) return;
    state.wallLoading = true;
    state.wallError = null;
    if (state.tab === "plaza") renderView();
    try {
      const payload = await api(`/api/wall?playerId=${encodeURIComponent(state.playerId)}`, { method: "GET" });
      state.wall = mergeWall(payload.wall || [], state.wallBuffer);
      state.wallLoaded = true;
      state.wallBuffer = [];
    } catch (error) {
      state.wallError = error.message || "没能打开广场，请稍后再试。";
    } finally {
      state.wallLoading = false;
      if (state.tab === "plaza") {
        setPlazaDot(false);
        renderView();
      }
    }
  }

  async function loadFriends(options = {}) {
    if (state.friendsLoading) return;
    if (state.friendsLoaded && !options.force && !options.silent) return;
    state.friendsLoading = true;
    state.friendsError = null;
    if (state.tab === "friends" && !state.friendVisit && !options.silent) renderView();
    try {
      const payload = await api(`/api/friends?playerId=${encodeURIComponent(state.playerId)}`, { method: "GET" });
      state.friends = Array.isArray(payload.friends) ? payload.friends : [];
      if (payload.friendCode) state.player.friendCode = payload.friendCode;
      state.friendsLoaded = true;
    } catch (error) {
      if (!state.friendsLoaded || !options.silent) {
        state.friendsError = error.message || "没能打开好友列表，请稍后再试。";
      }
    } finally {
      state.friendsLoading = false;
      if (state.tab === "friends" && !state.friendVisit) {
        setFriendsDot(false);
        renderView();
      }
    }
  }

  function fallbackCopyText(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    area.remove();
    return copied;
  }

  async function copyOwnFriendCode() {
    const code = formatFriendCode(state.player && state.player.friendCode);
    if (!code) {
      toast("好友码还在生成，请稍后再试。", "error");
      return;
    }
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(code);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) copied = fallbackCopyText(code);
    if (copied) toast(`好友码 ${code} 已复制。`);
    else toast(`好友码是 ${code}，请长按或手动复制。`);
  }

  async function addFriendByCode(form) {
    if (state.friendAddBusy) return;
    const input = form.elements.namedItem("friendCode");
    const code = normalizeFriendCode(input ? input.value : "");
    state.friendAddCode = code;
    state.friendAddError = null;
    if (!isValidFriendCode(code)) {
      state.friendAddError = "好友码格式不正确，应该是 6 位字母数字，例如 ABC-DEF。";
      if (state.tab === "friends" && !state.friendVisit) renderView();
      return;
    }
    state.friendAddBusy = true;
    if (input) input.disabled = true;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) {
      submit.disabled = true;
      submit.textContent = "正在添加…";
    }
    try {
      const payload = await api("/api/friends/add", {
        method: "POST",
        body: { playerId: state.playerId, code }
      });
      state.friends = Array.isArray(payload.friends) ? payload.friends : state.friends;
      state.friendsLoaded = true;
      state.friendAddCode = "";
      state.friendAddError = null;
      state.friendAddBusy = false;
      if (state.tab === "friends" && !state.friendVisit) renderView();
      Sound.play("tap");
      toast(`已添加 ${payload.friend && payload.friend.name ? payload.friend.name : "好友"}，你们现在可以互相串门了。`);
    } catch (error) {
      state.friendAddBusy = false;
      state.friendAddError = error.message || "添加好友失败，请稍后再试。";
      if (state.tab === "friends" && !state.friendVisit) renderView();
      else if (state.tab === "friends") toast(state.friendAddError, "error");
    }
  }

  async function openFriendVisit(code, name) {
    const normalized = normalizeFriendCode(code);
    if (!isValidFriendCode(normalized)) {
      toast("好友码格式不正确。", "error");
      return;
    }
    state.friendVisit = {
      code: normalized,
      name: name || "好友",
      loading: true,
      error: null,
      data: null
    };
    if (state.tab === "friends") renderView();
    window.scrollTo({ top: 0, behavior: "auto" });
    try {
      const payload = await api(
        `/api/friends/visit?playerId=${encodeURIComponent(state.playerId)}&code=${encodeURIComponent(normalized)}`,
        { method: "GET" }
      );
      if (state.tab !== "friends" || !state.friendVisit || state.friendVisit.code !== normalized) return;
      if (typeof payload.now === "number") state.serverOffset = payload.now - Date.now();
      state.friendVisit.loading = false;
      state.friendVisit.error = null;
      state.friendVisit.data = payload;
      state.friendVisit.name = payload.friend && payload.friend.name ? payload.friend.name : state.friendVisit.name;
      renderView();
    } catch (error) {
      if (state.tab !== "friends" || !state.friendVisit || state.friendVisit.code !== normalized) return;
      state.friendVisit.loading = false;
      state.friendVisit.error = error.message || "没能拜访这间小屋，请稍后再试。";
      renderView();
    }
  }

  async function refreshFriendVisit() {
    const visit = state.friendVisit;
    if (!visit || !visit.code) return;
    await openFriendVisit(visit.code, visit.name);
  }

  function renderView(options = {}) {
    if (!state.player || !state.config) return;
    if (state.tab === "journal") view.innerHTML = renderJournal();
    else if (state.tab === "plaza") view.innerHTML = renderPlaza();
    else if (state.tab === "friends") view.innerHTML = renderFriends();
    else view.innerHTML = renderHome();

    if (options.animate) {
      view.classList.remove("view-enter");
      void view.offsetWidth;
      view.classList.add("view-enter");
      window.setTimeout(() => view.classList.remove("view-enter"), 520);
    }
    updateHeader();
    updateDynamicUI({ forceRelative: true });
  }

  function switchTab(tab, options = {}) {
    if (!TABS.includes(tab)) return;
    if (!state.player) return;
    const animate = options.animate !== false;
    if (state.tab === "friends" && tab !== "friends") state.friendVisit = null;
    state.tab = tab;
    activateTabUI(tab);
    if (options.updateHash !== false) {
      const nextHash = tab === "home" ? "" : `#${tab}`;
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
    }
    if (tab === "plaza") setPlazaDot(false);
    if (tab === "friends") setFriendsDot(false);
    renderView({ animate });
    if (tab === "plaza" && !state.wallLoaded) loadWall();
    if (tab === "friends") loadFriends({ force: true, silent: state.friendsLoaded });
    if (options.scroll !== false) {
      const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: animate && !reduceMotion ? "smooth" : "auto" });
    }
  }

  function updateGardenUI() {
    if (!state.player || !state.config) return;
    const live = computeGarden();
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
      button.disabled = live.ready <= 0 || pending.has("garden");
    });
  }

  function scheduleArrivalCheck(trip) {
    const current = now();
    if (arrivalCheck.tripId === trip.id && current - arrivalCheck.at < ARRIVAL_CHECK_COOLDOWN) return;
    arrivalCheck = { tripId: trip.id, at: current };
    window.setTimeout(() => {
      // 即使 SSE 掉线，到了时间也主动问服务器一次；
      // 服务器会把“是否已归来”重新算一遍，保证离线时间不会吞掉旅行。
      refreshBootstrap({ silent: true });
    }, 900);
  }

  function updateTripUI() {
    const trip = state.player.trip;
    if (trip) {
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
      if (remaining <= 0) scheduleArrivalCheck(trip);
    }
    $$("[data-friend-trip-countdown]").forEach((element) => {
      const returnAt = Number(element.dataset.friendTripCountdown);
      if (!Number.isFinite(returnAt)) return;
      const remaining = Math.max(0, returnAt - now());
      element.textContent = remaining > 0 ? formatCountdown(remaining) : "就快到了";
    });
  }

  function updateRelativeTimes() {
    $$("[data-relative]").forEach((element) => {
      const timestamp = Number(element.dataset.relative);
      if (Number.isFinite(timestamp)) element.textContent = formatRelative(timestamp);
    });
  }

  function updateDynamicUI(options = {}) {
    if (!state.player || !state.config) return;
    updateGardenUI();
    updateTripUI();
    const current = now();
    if (options.forceRelative || current - lastRelativeUpdate > 30000) {
      updateRelativeTimes();
      lastRelativeUpdate = current;
    }
  }

  function clockTick() {
    if (!state.player) return;
    updateDynamicUI();
    const current = Date.now();
    if (eventSource && eventSource.readyState === 2 && current - lastReconnectAttempt > 3000) {
      connectStream();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 行囊弹窗                                                            */
  /* ------------------------------------------------------------------ */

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
    if (!state.player) return;
    const foods = state.config.foods;
    const charms = state.config.charms;
    const total = packTotal();
    const shortfall = total === null ? 0 : Math.max(0, total - state.player.clovers);
    const canSend = total !== null && shortfall === 0 && !state.pack.submitting;
    const noAffordableFood = !foods.some((food) => food.cost <= state.player.clovers);
    const noCharm = { id: "", name: "轻装出发", emoji: "🍃", cost: 0, rarityBonus: 0, desc: "什么也不带，把方向交给风。" };
    const libraryCount = state.photosCount;

    packCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-pack" aria-label="关闭行囊">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="modal-head">
        <span class="eyebrow">PACK THE BAG</span>
        <h2 id="packTitle">给否姐收拾行囊</h2>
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
      <p class="pack-photo-note">
        <svg class="icon" aria-hidden="true"><use href="#icon-camera"/></svg>
        <span>${libraryCount
          ? "明信片图片和文字会从图文库随机抽取；去房间左下角上传新的照片和文字。"
          : "图文库还没有可用图文，这一趟会先用目的地插画和文案；去房间左下角上传照片和文字吧。"}</span>
      </p>
      <footer class="pack-foot">
        <div class="pack-total">
          <span class="pack-total-label">本次旅费</span>
          <strong>${total === null ? "—" : total}<small> 株</small></strong>
          ${shortfall > 0
            ? `<p class="pack-short">还差 ${shortfall} 株，<button class="text-link" type="button" data-action="close-pack-to-home">去窗台收三叶草</button></p>`
            : `<p class="pack-note">出发后还剩 ${state.player.clovers - (total || 0)} 株${noAffordableFood ? "，先收一些再出发吧。" : ""}</p>`}
        </div>
        <button class="btn btn-primary btn-lg pack-submit" type="button" data-action="start-trip"${canSend ? "" : " disabled"}>
          ${state.pack.submitting ? "正在系好鞋带…" : `送否姐出发 <svg class="icon" aria-hidden="true"><use href="#icon-arrow"/></svg>`}
        </button>
      </footer>`;
  }

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("image decode failed"));
      };
      image.src = url;
    });
  }

  /**
   * 上传前先把照片缩到最长边 1600px 的 JPEG：
   * 既节省免费服务器的空间，也能顺手清掉手机照片里可能带的拍摄位置等元数据。
   */
  async function compressImageFile(file) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      throw new ApiError("只支持 JPG、PNG、WebP 格式的照片。", 415, "PHOTO_TYPE");
    }
    if (file.size > 20 * 1024 * 1024) {
      throw new ApiError("这张照片太大了，请选一张小于 20MB 的原图。", 413, "PHOTO_TOO_LARGE");
    }

    let source = null;
    let width = 0;
    let height = 0;
    if (typeof window.createImageBitmap === "function") {
      try {
        source = await window.createImageBitmap(file, { imageOrientation: "from-image" });
        width = source.width;
        height = source.height;
      } catch {
        source = null;
      }
    }
    if (!source) {
      source = await loadImageElement(file);
      width = source.naturalWidth;
      height = source.naturalHeight;
    }
    if (!width || !height) throw new Error("image is empty");

    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (typeof source.close === "function") source.close();
    return canvas.toDataURL("image/jpeg", 0.82);
  }

  function resetPhotoUpload() {
    state.photoUpload = { dataUrl: null, preview: "", caption: "", busy: false, error: "" };
  }

  function renderPhotoUploadModal() {
    if (!photoUploadCard) return;
    const upload = state.photoUpload;
    const count = state.photosCount;
    photoUploadCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-photo-upload" aria-label="关闭上传照片面板"${upload.busy ? " disabled" : ""}>
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="modal-head photo-upload-head">
        <span class="eyebrow">POSTCARD LIBRARY</span>
        <h2 id="photoUploadTitle">上传明信片图文</h2>
        <p>选一张照片，再写下这张明信片上的文字。每趟旅行都会从图文库随机抽一组，图片和文字会一一对应。</p>
      </header>
      <div class="photo-upload-preview-wrap">
        ${upload.preview
          ? `<div class="photo-upload-preview"><img src="${upload.preview}" alt="待上传的明信片照片" draggable="false"></div>`
          : `<div class="photo-upload-empty">
              <span class="photo-upload-empty-icon"><svg class="icon" aria-hidden="true"><use href="#icon-camera"/></svg></span>
              <strong>还没有选择照片</strong>
              <p>支持 JPG / PNG / WebP，上传前会自动压缩到最长边 1600px。</p>
            </div>`}
        <button class="btn btn-cream btn-sm photo-upload-choose" type="button" data-action="choose-photo"${upload.busy ? " disabled" : ""}>${upload.preview ? "换一张照片" : "选择照片"}</button>
      </div>
      <label class="photo-upload-field" for="photoCaptionInput">
        <span>明信片文字</span>
        <textarea id="photoCaptionInput" name="photoCaption" rows="3" maxlength="300" placeholder="写下这张照片想说的话……"${upload.busy ? " disabled" : ""}>${escapeHTML(upload.caption)}</textarea>
        <small>这段文字会和照片一起存进图文库；最多 300 字。</small>
      </label>
      <p class="auth-error" role="alert"${upload.error ? "" : " hidden"}>${escapeHTML(upload.error || "")}</p>
      <p class="photo-upload-count">图文库现有 <b>${count}</b> 组，每趟旅行随机抽取一组。</p>
      <button class="btn btn-primary btn-lg photo-upload-submit" type="button" data-action="submit-photo-upload"${upload.busy ? " disabled" : ""}>${upload.busy ? "正在上传图文…" : "上传到图文库"}</button>`;
  }

  function openPhotoUploadDialog() {
    if (!photoDialog || !state.player) return;
    resetPhotoUpload();
    renderPhotoUploadModal();
    if (!photoDialog.open) photoDialog.showModal();
    window.setTimeout(() => {
      const choose = $(".photo-upload-choose", photoUploadCard);
      if (choose) choose.focus({ preventScroll: true });
    }, 30);
  }

  async function handlePhotoFilePicked(file) {
    if (!file || !photoDialog.open || state.photoUpload.busy) return;
    const captionInput = $("#photoCaptionInput", photoUploadCard);
    if (captionInput) state.photoUpload.caption = captionInput.value;
    state.photoUpload.busy = true;
    state.photoUpload.error = "";
    renderPhotoUploadModal();
    try {
      const dataUrl = await compressImageFile(file).catch(() => {
        throw new ApiError("这张照片无法读取，请换一张 JPG、PNG 或 WebP 图片。", 415, "PHOTO_DECODE");
      });
      state.photoUpload.dataUrl = dataUrl;
      state.photoUpload.preview = dataUrl;
      state.photoUpload.busy = false;
      renderPhotoUploadModal();
      window.setTimeout(() => {
        const textarea = $("#photoCaptionInput", photoUploadCard);
        if (textarea) textarea.focus({ preventScroll: true });
      }, 30);
    } catch (error) {
      state.photoUpload.busy = false;
      state.photoUpload.error = error.message || "照片读取失败，请换一张再试试。";
      renderPhotoUploadModal();
      Sound.play("error");
    }
  }

  async function submitPhotoUpload() {
    if (state.photoUpload.busy) return;
    const captionInput = $("#photoCaptionInput", photoUploadCard);
    const caption = String(captionInput ? captionInput.value : state.photoUpload.caption || "").trim();
    state.photoUpload.caption = caption;
    state.photoUpload.error = "";
    if (!state.photoUpload.dataUrl) {
      state.photoUpload.error = "先选一张照片吧。";
      renderPhotoUploadModal();
      return;
    }
    if (!caption) {
      state.photoUpload.error = "给这张明信片写一段文字吧。";
      renderPhotoUploadModal();
      window.setTimeout(() => {
        const textarea = $("#photoCaptionInput", photoUploadCard);
        if (textarea) textarea.focus({ preventScroll: true });
      }, 30);
      return;
    }
    if (Array.from(caption).length > 300) {
      state.photoUpload.error = "明信片文字最多 300 字。";
      renderPhotoUploadModal();
      return;
    }
    state.photoUpload.busy = true;
    renderPhotoUploadModal();
    try {
      const payload = await api("/api/photos", {
        method: "POST",
        body: { playerId: state.playerId, dataUrl: state.photoUpload.dataUrl, caption }
      });
      applyPayload(payload);
      state.photoUpload.busy = false;
      if (photoDialog.open) photoDialog.close();
      resetPhotoUpload();
      renderView();
      Sound.play("photo");
      toast("照片和文字已加入图文库，下一趟旅行有机会抽到它。");
    } catch (error) {
      state.photoUpload.busy = false;
      state.photoUpload.error = error.message || "上传失败，请稍后再试。";
      renderPhotoUploadModal();
      Sound.play("error");
    }
  }

  function homeDefaults() {
    const home = (state.config && state.config.travel && state.config.travel.home) || {};
    return {
      name: home.name || "小屋",
      latitude: Number(home.latitude) || 0,
      longitude: Number(home.longitude) || 0
    };
  }

  function renderHomeSettingsDialog() {
    if (!homeCard) return;
    const form = state.homeForm;
    const current = homeOf();
    const defaults = homeDefaults();
    homeCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-home-settings" aria-label="关闭小屋地址设置"${form.busy ? " disabled" : ""}>
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="modal-head home-head">
        <span class="eyebrow">HOME ADDRESS</span>
        <h2 id="homeDialogTitle">小屋地址</h2>
        <p>地址名称会出现在明信片的路线里，经纬度只用来计算路线距离。旅行时长仍然是半小时到一天随机，不受地址影响。</p>
      </header>
      <div class="home-current">
        <span>当前地址</span>
        <strong>${escapeHTML(current.name)}</strong>
        <small>${escapeHTML(current.region || "手动设置")}</small>
      </div>
      <label class="home-field" for="homeNameInput">
        <span>地址名称</span>
        <input id="homeNameInput" type="text" maxlength="30" placeholder="例如：新疆、成都、巴黎" value="${escapeHTML(form.name)}"${form.busy ? " disabled" : ""}>
        <small>最多 30 字，可以写城市、地区或小屋的名字。</small>
      </label>
      <div class="home-coords">
        <label class="home-field" for="homeLatInput">
          <span>纬度</span>
          <input id="homeLatInput" type="number" inputmode="decimal" step="0.0001" min="-90" max="90" placeholder="-90 ~ 90" value="${escapeHTML(form.latitude)}"${form.busy ? " disabled" : ""}>
        </label>
        <label class="home-field" for="homeLngInput">
          <span>经度</span>
          <input id="homeLngInput" type="number" inputmode="decimal" step="0.0001" min="-180" max="180" placeholder="-180 ~ 180" value="${escapeHTML(form.longitude)}"${form.busy ? " disabled" : ""}>
        </label>
      </div>
      <p class="home-hint">现在默认是${escapeHTML(defaults.name)}（乌鲁木齐附近：${escapeHTML(String(defaults.latitude))}, ${escapeHTML(String(defaults.longitude))}）。经纬度可以在地图软件里搜索地点后查看。</p>
      <p class="auth-error" role="alert"${form.error ? "" : " hidden"}>${escapeHTML(form.error || "")}</p>
      <div class="home-actions">
        <button class="btn btn-cream btn-sm" type="button" data-action="fill-default-home"${form.busy ? " disabled" : ""}>填入${escapeHTML(defaults.name)}默认</button>
        <button class="btn btn-primary" type="button" data-action="save-home"${form.busy ? " disabled" : ""}>${form.busy ? "正在保存…" : "保存地址"}</button>
      </div>`;
  }

  function openHomeSettingsDialog() {
    if (!homeDialog || !state.player) return;
    const home = homeOf();
    state.homeForm = {
      name: home.name || "",
      latitude: home.latitude ?? "",
      longitude: home.longitude ?? "",
      busy: false,
      error: ""
    };
    renderHomeSettingsDialog();
    if (!homeDialog.open) homeDialog.showModal();
    window.setTimeout(() => {
      const nameInput = $("#homeNameInput", homeCard);
      if (nameInput) nameInput.focus({ preventScroll: true });
    }, 30);
  }

  function fillDefaultHome() {
    if (state.homeForm.busy) return;
    const defaults = homeDefaults();
    state.homeForm = {
      name: defaults.name,
      latitude: defaults.latitude,
      longitude: defaults.longitude,
      busy: false,
      error: ""
    };
    renderHomeSettingsDialog();
    toast(`已填入${defaults.name}坐标，点「保存地址」生效。`);
  }

  async function saveHomeSettings() {
    if (state.homeForm.busy) return;
    const nameInput = $("#homeNameInput", homeCard);
    const latInput = $("#homeLatInput", homeCard);
    const lngInput = $("#homeLngInput", homeCard);
    const name = String(nameInput ? nameInput.value : state.homeForm.name || "").trim();
    const rawLat = String(latInput ? latInput.value : state.homeForm.latitude ?? "").trim();
    const rawLng = String(lngInput ? lngInput.value : state.homeForm.longitude ?? "").trim();
    state.homeForm.name = name;
    state.homeForm.latitude = rawLat;
    state.homeForm.longitude = rawLng;
    state.homeForm.error = "";
    const fail = (message) => {
      state.homeForm.busy = false;
      state.homeForm.error = message;
      renderHomeSettingsDialog();
      Sound.play("error");
    };
    if (!name) return fail("给小屋起个名字吧。");
    if (Array.from(name).length > 30) return fail("小屋地址名称最多 30 字。");
    const latitude = Number(rawLat);
    const longitude = Number(rawLng);
    if (rawLat === "" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return fail("纬度需要在 -90 到 90 之间。");
    }
    if (rawLng === "" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return fail("经度需要在 -180 到 180 之间。");
    }
    state.homeForm.busy = true;
    renderHomeSettingsDialog();
    try {
      const payload = await api("/api/home", {
        method: "POST",
        body: { playerId: state.playerId, name, latitude, longitude }
      });
      applyPayload(payload);
      state.homeForm.busy = false;
      if (homeDialog.open) homeDialog.close();
      renderView();
      Sound.play("tap");
      toast("小屋地址已保存，新明信片会从新地址出发。");
    } catch (error) {
      state.homeForm.busy = false;
      state.homeForm.error = error.message || "地址保存失败，请稍后再试。";
      renderHomeSettingsDialog();
      Sound.play("error");
    }
  }

  function openPack() {
    if (!state.player) return;
    if (state.player.trip) {
      toast("否姐还在路上，等她寄回明信片再准备下一趟吧。");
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

  async function startTrip() {
    if (state.pack.submitting) return;
    const food = foodOf(state.pack.foodId);
    const charm = charmOf(state.pack.charmId);
    if (!food) {
      toast("先为否姐选一份干粮。", "error");
      return;
    }
    const total = food.cost + (charm ? charm.cost : 0);
    if (state.player.clovers < total) {
      toast(`三叶草还差 ${total - state.player.clovers} 株，去窗台收一收吧。`, "error");
      Sound.play("error");
      return;
    }
    state.pack.submitting = true;
    renderPackModal();
    try {
      const payload = await api("/api/trip/start", {
        method: "POST",
        body: {
          playerId: state.playerId,
          foodId: food.id,
          charmId: charm ? charm.id : null
        }
      });
      state.pack.submitting = false;
      applyPayload(payload);
      state.pack.charmId = null;
      if (packDialog.open) packDialog.close();
      updateHeader();
      renderView();
      Sound.play("send");
      toast(`否姐带着${food.emoji}${food.name}出发啦，目的地和明信片都是随机的。`);
    } catch (error) {
      state.pack.submitting = false;
      if (packDialog.open) renderPackModal();
      Sound.play("error");
      toast(error.message || "没能出发，请稍后再试。", "error");
      if (error.code === "TRIP_ACTIVE" || error.code === "NOT_ENOUGH_CLOVERS") {
        await refreshBootstrap({ silent: true });
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 明信片、点赞与三叶草                                                */
  /* ------------------------------------------------------------------ */

  function syncLikeButton(post) {
    const liked = Boolean(post.liked);
    $$('[data-action="like"]').forEach((button) => {
      if (button.dataset.postId !== post.id) return;
      button.classList.toggle("is-liked", liked);
      button.setAttribute("aria-pressed", String(liked));
      const count = $("[data-like-count]", button);
      if (count) count.textContent = String(Number(post.likes) || 0);
      const use = $("use", button);
      if (use) use.setAttribute("href", liked ? "#icon-heart-fill" : "#icon-heart");
    });
  }

  function syncLikeCount(postId, likes) {
    $$('[data-action="like"]').forEach((button) => {
      if (button.dataset.postId !== postId) return;
      const count = $("[data-like-count]", button);
      if (count) count.textContent = String(Number(likes) || 0);
    });
  }

  async function likePost(button) {
    const postId = button.dataset.postId;
    if (!postId) return;
    const key = `like:${postId}`;
    if (pending.has(key)) return;
    pending.add(key);
    button.disabled = true;
    try {
      const payload = await api(`/api/wall/${encodeURIComponent(postId)}/like`, {
        method: "POST",
        body: { playerId: state.playerId }
      });
      const index = state.wall.findIndex((post) => post.id === postId);
      if (index >= 0 && payload.post) state.wall[index] = payload.post;
      if (payload.post) {
        syncLikeButton(payload.post);
        if (payload.post.liked) Sound.play("like");
      }
    } catch (error) {
      Sound.play("error");
      toast(error.message || "没能送出这颗心，请稍后再试。", "error");
    } finally {
      pending.delete(key);
      $$('[data-action="like"]').forEach((item) => {
        if (item.dataset.postId === postId) item.disabled = false;
      });
    }
  }

  async function collectGarden() {
    if (pending.has("garden")) return;
    pending.add("garden");
    updateGardenUI();
    try {
      const payload = await api("/api/garden/collect", {
        method: "POST",
        body: { playerId: state.playerId }
      });
      const gained = Number(payload.collected) || 0;
      applyPayload(payload);
      updateHeader();
      renderView();
      if (gained > 0) {
        Sound.play("collect");
        toast(`收获 ${gained} 株三叶草，否姐的旅费又多了一点。`);
      } else {
        toast("三叶草还没长好，再等一小会儿。");
      }
    } catch (error) {
      Sound.play("error");
      toast(error.message || "没能收获三叶草，请稍后再试。", "error");
    } finally {
      pending.delete("garden");
      updateGardenUI();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 归来明信片弹窗                                                      */
  /* ------------------------------------------------------------------ */

  function seenStorageKey(playerId) {
    return `foujie-last-seen:${playerId}`;
  }

  function loadSeenForCurrentPlayer() {
    if (!state.player) {
      state.lastSeenCardId = null;
      return;
    }
    let seen = safeGet(seenStorageKey(state.player.id));
    // 兼容升级前的游客：旧的全局 key 只在当前仍是游客身份时借用一次。
    if (!seen && state.player.id === state.guestId) seen = safeGet(STORAGE_SEEN_CARD);
    state.lastSeenCardId = seen || null;
  }

  function markCardSeen(cardId) {
    if (!cardId || !state.player) return;
    state.lastSeenCardId = cardId;
    safeSet(seenStorageKey(state.player.id), cardId);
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
        <span class="return-kicker"><i class="live-dot is-live"></i>叮咚 · 否姐回家了</span>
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
          <p class="return-share">这张明信片也已经同步到旅人广场，等大家来点赞。</p>
        </aside>
      </div>`;
    returnDialog.showModal();
    Sound.play("return");
  }

  function reconcileReturns() {
    const latest = state.player && state.player.postcards ? state.player.postcards[0] : null;
    if (!latest) return;
    // 只要有一张没看过的、更新的明信片就弹出来。
    // 第一次打开页面时玩家还没有明信片，所以不会打扰新玩家；
    // 而“第一次旅行在离线时结束、下次打开游戏”的情况会被正确补上。
    if (latest.id !== state.lastSeenCardId && !returnDialog.open) {
      showReturn(latest);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 从服务器同步                                                       */
  /* ------------------------------------------------------------------ */

  function syncUIAfterServerSnapshot() {
    if (!state.player) return;
    if (packDialog.open) {
      if (state.player.trip) packDialog.close();
      else renderPackModal();
    }
    updateHeader();
    renderView();
    reconcileReturns();
  }

  async function refreshBootstrap(options = {}) {
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const payload = await fetchBootstrap();
        applyPayload(payload);
        syncUIAfterServerSnapshot();
      } catch (error) {
        if (!options.silent) {
          Sound.play("error");
          toast(error.message || "刷新失败，请稍后再试。", "error");
        }
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  function handleStreamState(payload) {
    if (!payload.player) return;
    state.player = payload.player;
    if (typeof payload.now === "number") state.serverOffset = payload.now - Date.now();
    if (packDialog.open) {
      if (state.player.trip) packDialog.close();
      else renderPackModal();
    }
    updateHeader();
    renderView();
    reconcileReturns();
  }

  function handleWallNew(post) {
    if (!post || !post.id) return;
    if (!state.wallLoaded) {
      if (state.wallLoading) state.wallBuffer.push(post);
      if (state.tab === "plaza") {
        if (state.wallLoading) renderView();
        else loadWall();
      } else {
        setPlazaDot(true);
      }
      return;
    }

    state.wall = mergeWall([post], state.wall);

    if (state.tab === "plaza") {
      const columns = $("#wallColumns");
      if (columns) {
        if ($(".empty-state", view)) {
          renderView();
        } else {
          columns.insertAdjacentHTML("afterbegin", wallCardHTML(post, { arriving: true }));
          const cards = $$(".wall-card", columns);
          if (cards.length > state.config.game.wallLimit) cards[cards.length - 1].remove();
          const inserted = columns.firstElementChild;
          if (inserted) window.setTimeout(() => inserted.classList.remove("is-arriving"), 1000);
        }
      } else {
        renderView();
      }
      updateRelativeTimes();
    } else {
      setPlazaDot(true);
    }
  }

  function handleTripReturn(payload) {
    if (!payload.player) return;
    state.player = payload.player;
    if (typeof payload.now === "number") state.serverOffset = payload.now - Date.now();
    if (packDialog.open) packDialog.close();
    updateHeader();
    renderView();
    const card = payload.card || state.player.postcards[0];
    if (card) showReturn(card);
  }

  function parseEvent(event) {
    try {
      return JSON.parse(event.data);
    } catch {
      return null;
    }
  }

  function connectStream() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    const source = new EventSource(`/api/stream?playerId=${encodeURIComponent(state.playerId)}`);
    eventSource = source;
    lastReconnectAttempt = Date.now();
    setConnection(eventSourceEverConnected ? "reconnecting" : "connecting");

    source.addEventListener("hello", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (!payload) return;
      eventSourceEverConnected = true;
      setConnection("online");
      applyPayload(payload);
      syncUIAfterServerSnapshot();
      if (state.wallLoaded) loadWall({ force: true });
    });

    source.addEventListener("presence", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (payload && typeof payload.online === "number") {
        state.online = payload.online;
        updatePresenceUI();
      }
    });

    source.addEventListener("state", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (payload) handleStreamState(payload);
    });

    source.addEventListener("trip:return", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (payload) handleTripReturn(payload);
    });

    source.addEventListener("wall:new", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (payload) handleWallNew(payload.post);
    });

    source.addEventListener("wall:like", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (!payload || !state.wallLoaded) return;
      const post = state.wall.find((item) => item.id === payload.id);
      if (post) post.likes = Number(payload.likes) || 0;
      syncLikeCount(payload.id, payload.likes);
    });

    source.addEventListener("photos:update", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (!payload) return;
      if (typeof payload.photosCount === "number") state.photosCount = payload.photosCount;
      else if (Array.isArray(payload.photos)) state.photosCount = payload.photos.length;
    });

    source.addEventListener("friends:update", (event) => {
      if (eventSource !== source) return;
      const payload = parseEvent(event);
      if (!payload) return;
      if (typeof payload.now === "number") state.serverOffset = payload.now - Date.now();
      if (!payload.byMe) {
        toast(`${payload.friendName || "有人"} 添加你为好友，去好友页看看吧。`);
        if (state.tab !== "friends") setFriendsDot(true);
      }
      if (state.friendsLoaded || state.tab === "friends") {
        loadFriends({ force: true, silent: true });
      }
    });

    source.onerror = () => {
      if (eventSource !== source) return;
      setConnection("reconnecting");
    };
  }

  /* ------------------------------------------------------------------ */
  /* 提示条                                                              */
  /* ------------------------------------------------------------------ */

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

  /* ------------------------------------------------------------------ */
  /* 账户：注册、登录、退出                                              */
  /* ------------------------------------------------------------------ */

  function setFlash(message, tone = "default") {
    try {
      window.sessionStorage.setItem("foujie-flash", JSON.stringify({ message, tone }));
    } catch {
      /* 没有 sessionStorage 时忽略，重新加载后不显示提示 */
    }
  }

  function consumeFlash() {
    try {
      const raw = window.sessionStorage.getItem("foujie-flash");
      if (!raw) return;
      window.sessionStorage.removeItem("foujie-flash");
      const flash = JSON.parse(raw);
      if (flash && flash.message) toast(flash.message, flash.tone === "error" ? "error" : "default");
    } catch {
      /* 忽略损坏的 flash 数据 */
    }
  }

  function notifyAuthChanged() {
    if (!authChannel) return;
    try {
      authChannel.postMessage({ type: "auth-changed", at: Date.now() });
    } catch {
      /* 忽略跨标签页通知失败 */
    }
  }

  function reloadAfterAuth(message) {
    if (message) setFlash(message);
    notifyAuthChanged();
    window.location.reload();
  }

  function focusAuthUsername() {
    window.setTimeout(() => {
      const input = $("#authUsername", accountCard);
      if (input && !state.auth.busy) input.focus({ preventScroll: true });
    }, 30);
  }

  function renderAccountDialog() {
    if (!accountCard) return;
    if (state.account) {
      const account = state.account;
      const player = state.player;
      accountCard.innerHTML = `
        <button class="modal-close" type="button" data-action="close-account" aria-label="关闭账户面板">
          <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
        </button>
        <header class="account-head">
          <span class="account-avatar account-avatar--large" aria-hidden="true">${escapeHTML(firstCharacter(account.username))}</span>
          <div>
            <span class="eyebrow">YOUR TRAVEL ACCOUNT</span>
            <h2 id="accountTitle">${escapeHTML(account.username)}</h2>
            <p>已登录。同一个账户在不同设备登录，会共享同一间小屋、三叶草、旅行和手账。</p>
          </div>
        </header>
        <div class="account-info-grid">
          <div><span>当前旅人</span><strong>${escapeHTML(player ? player.name : account.username)}</strong></div>
          <div><span>账户创建</span><strong>${formatDate(account.createdAt)}</strong></div>
          <div><span>三叶草</span><strong>${player ? player.clovers : 0} 株</strong></div>
          <div><span>明信片</span><strong>${player ? player.postcards.length : 0} 张</strong></div>
        </div>
        <div class="account-actions">
          <button class="btn btn-ghost" type="button" data-action="logout"${state.auth.busy ? " disabled" : ""}>${state.auth.busy ? "正在退出…" : "退出登录"}</button>
          <button class="btn btn-primary" type="button" data-action="close-account">继续旅行</button>
        </div>
        <p class="account-note">退出后会回到这台设备的游客身份；账户里的手账、三叶草和照片不会丢，下次登录还能继续。同一个账户可以在多台设备同时登录。</p>`;
      return;
    }

    const mode = state.auth.mode === "register" ? "register" : "login";
    const busy = state.auth.busy;
    const isRegister = mode === "register";
    accountCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-account" aria-label="关闭账户面板">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="account-head">
        <span class="account-avatar account-avatar--large account-avatar--empty" aria-hidden="true"><svg class="icon"><use href="#icon-user"/></svg></span>
        <div>
          <span class="eyebrow">YOUR TRAVEL ACCOUNT</span>
          <h2 id="accountTitle">${isRegister ? "创建旅行账户" : "登录旅行账户"}</h2>
          <p>同一个账户在不同设备登录，会共享同一间小屋、三叶草、旅行和手账。</p>
        </div>
      </header>
      <div class="auth-tabs" role="tablist" aria-label="账户操作">
        <button class="auth-tab${mode === "login" ? " is-active" : ""}" type="button" role="tab" aria-selected="${mode === "login"}" data-action="auth-mode" data-mode="login"${busy ? " disabled" : ""}>登录</button>
        <button class="auth-tab${isRegister ? " is-active" : ""}" type="button" role="tab" aria-selected="${isRegister}" data-action="auth-mode" data-mode="register"${busy ? " disabled" : ""}>创建账户</button>
      </div>
      <form class="auth-form" data-auth-form="${mode}" novalidate>
        <label class="auth-field">
          <span>账户名</span>
          <input id="authUsername" name="username" type="text" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="2～20 位中文、字母、数字或下划线" value="${escapeHTML(state.auth.username)}"${busy ? " disabled" : ""}>
        </label>
        <label class="auth-field">
          <span>密码</span>
          <input id="authPassword" name="password" type="password" maxlength="72" autocomplete="${isRegister ? "new-password" : "current-password"}" placeholder="6～72 位"${busy ? " disabled" : ""}>
        </label>
        ${isRegister ? `
          <label class="auth-field">
            <span>确认密码</span>
            <input id="authConfirm" name="confirmPassword" type="password" maxlength="72" autocomplete="new-password" placeholder="再输入一次密码"${busy ? " disabled" : ""}>
          </label>` : ""}
        <p class="auth-error" id="authError" role="alert"${state.auth.error ? "" : " hidden"}>${escapeHTML(state.auth.error)}</p>
        <button class="btn btn-primary btn-lg auth-submit" type="submit"${busy ? " disabled" : ""}>${busy ? (isRegister ? "正在创建账户…" : "正在登录…") : (isRegister ? "创建账户并绑定当前进度" : "登录")}</button>
      </form>
      <p class="auth-note">${isRegister
        ? "创建后，这个浏览器里的游客进度（三叶草、手账、未完成的旅行等）会绑定到新账户；账户名也会成为广场上的名字。密码只以加盐哈希形式保存。"
        : "登录后会切换到账户里的旅人数据；这台设备原来的游客进度会留在本机，退出登录后还能回去。"}</p>
      <p class="auth-note auth-note--muted">目前没有邮箱找回或密码重置功能，请把账户名和密码记好。</p>`;
  }

  function openAccountDialog() {
    if (!accountDialog || !accountCard) return;
    state.auth.busy = false;
    state.auth.error = "";
    if (!state.account) {
      state.auth.mode = "login";
      state.auth.username = "";
    }
    renderAccountDialog();
    if (!accountDialog.open) accountDialog.showModal();
    if (!state.account) focusAuthUsername();
  }

  function switchAuthMode(mode) {
    if (state.auth.busy) return;
    const usernameInput = $("#authUsername", accountCard);
    if (usernameInput) state.auth.username = usernameInput.value;
    state.auth.mode = mode === "register" ? "register" : "login";
    state.auth.error = "";
    renderAccountDialog();
    focusAuthUsername();
  }

  async function submitAuthForm(form) {
    if (state.auth.busy) return;
    const mode = form.dataset.authForm === "register" ? "register" : "login";
    const username = String(form.elements.namedItem("username").value || "").trim();
    const password = String(form.elements.namedItem("password").value || "");
    const confirm = mode === "register" ? String(form.elements.namedItem("confirmPassword").value || "") : "";
    state.auth.username = username;
    state.auth.error = "";

    if (!/^[\p{L}\p{N}_]{2,20}$/u.test(username)) {
      state.auth.error = "账户名需要 2～20 位中文、字母、数字或下划线。";
      renderAccountDialog();
      focusAuthUsername();
      return;
    }
    if (Array.from(password).length < 6 || Array.from(password).length > 72) {
      state.auth.error = "密码长度需要在 6～72 位之间。";
      renderAccountDialog();
      focusAuthUsername();
      return;
    }
    if (mode === "register" && password !== confirm) {
      state.auth.error = "两次输入的密码不一致，请再检查一下。";
      renderAccountDialog();
      focusAuthUsername();
      return;
    }

    state.auth.busy = true;
    const submit = $(".auth-submit", form);
    form.querySelectorAll("input, button").forEach((element) => { element.disabled = true; });
    accountCard.querySelectorAll(".auth-tab, .modal-close").forEach((element) => { element.disabled = true; });
    if (submit) submit.textContent = mode === "register" ? "正在创建账户…" : "正在登录…";

    try {
      const payload = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: mode === "register"
          ? { username, password, playerId: state.playerId }
          : { username, password }
      });
      if (mode === "register") rotateGuestId();
      const displayName = payload && payload.account && payload.account.username ? payload.account.username : username;
      state.auth.busy = false;
      reloadAfterAuth(mode === "register"
        ? `账户「${displayName}」创建成功，当前游客进度已经绑定。`
        : `欢迎回来，${displayName}。`);
    } catch (error) {
      state.auth.busy = false;
      state.auth.error = error.message || (mode === "register" ? "创建账户失败，请稍后再试。" : "登录失败，请稍后再试。");
      renderAccountDialog();
      Sound.play("error");
      const errorBox = $("#authError", accountCard);
      if (errorBox) errorBox.scrollIntoView({ block: "nearest" });
    }
  }

  async function logoutAccount() {
    if (state.auth.busy) return;
    state.auth.busy = true;
    if (accountCard) {
      const button = $('[data-action="logout"]', accountCard);
      if (button) {
        button.disabled = true;
        button.textContent = "正在退出…";
      }
    }
    try {
      await api("/api/auth/logout", { method: "POST", body: {} });
      state.auth.busy = false;
      reloadAfterAuth("已退出登录，现在是这台设备的游客身份。");
    } catch (error) {
      state.auth.busy = false;
      Sound.play("error");
      toast(error.message || "退出登录失败，请稍后再试。", "error");
      if (accountDialog && accountDialog.open) renderAccountDialog();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 安装为 App（PWA）                                                  */
  /* ------------------------------------------------------------------ */

  function isStandaloneMode() {
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches)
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
    const standalone = isStandaloneMode();
    installButton.hidden = standalone;
    installButton.classList.toggle("is-ready", Boolean(deferredInstallPrompt));
    installButton.title = deferredInstallPrompt ? "立即安装「旅行否姐」App" : "把否姐装成 App";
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
    const shareIcon = '<svg class="icon install-inline-icon" aria-hidden="true"><use href="#icon-share"/></svg>';

    let body = "";
    if (standalone) {
      body = `
        <div class="install-done">
          <span class="install-done-mark" aria-hidden="true">✓</span>
          <div><strong>你现在正在 App 模式里</strong><p>这个页面已经以独立窗口运行，不需要再次安装。</p></div>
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
          <span>独立主屏图标</span><span>全屏无地址栏</span><span>无需应用商店</span>
        </div>
        <div class="install-actions">
          <button class="btn btn-primary btn-lg" type="button" data-action="install-now">
            <svg class="icon" aria-hidden="true"><use href="#icon-install"/></svg>立即安装
          </button>
          <button class="btn btn-ghost" type="button" data-action="close-install">稍后再说</button>
        </div>
        <p class="install-note">安装完成后，主屏幕上会出现否姐的三叶草图标。想卸载时，像普通 App 一样移除即可。</p>`;
    } else if (android && !secure) {
      body = `
        <div class="install-warning">
          <strong>当前地址还不能作为独立 App 安装</strong>
          <p>Android 浏览器只有在 HTTPS（或本机 localhost）下才会开放真正的「安装应用」。通过 <code>http://</code> 局域网地址访问时，通常只能创建普通快捷方式。</p>
        </div>
        <ol class="install-steps">
          ${installStepHTML(1, "从浏览器菜单添加快捷方式", "打开浏览器右上角的菜单，选择「添加到主屏幕」，屏幕上会出现一个快捷图标。")}
          ${installStepHTML(2, "想完全像 App 一样使用", "把游戏部署到一个 HTTPS 地址，或者用 HTTPS 隧道转发本机服务，再在手机上打开新地址。")}
          ${installStepHTML(3, "在 HTTPS 地址下重新点「安装 App」", "那时这里会出现「立即安装」按钮，安装后就能全屏运行。")}
        </ol>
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
          ${installStepHTML(3, "确认安装", "确认名称和图标后点「安装」，主屏幕上就会出现否姐。")}
        </ol>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>
        <p class="install-note">如果暂时没有看到安装选项，刷新页面等几秒后再点一次「安装 App」。</p>`;
    } else if (!secure) {
      body = `
        <div class="install-warning">
          <strong>需要 HTTPS 或 localhost 才能安装成 App</strong>
          <p>当前页面不是安全上下文，浏览器不会开放完整的安装能力。可以先用浏览器菜单添加书签；要安装成独立应用，请把服务部署到 HTTPS，或在本机用 <code>localhost</code> 打开。</p>
        </div>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="copy-url">复制当前地址</button>
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>`;
    } else {
      body = `
        <p class="install-lead">在电脑上也可以把否姐装成一个独立的小窗口：</p>
        <ol class="install-steps">
          ${installStepHTML(1, "看地址栏右侧", "如果出现了安装图标（显示器带向下箭头），直接点它。")}
          ${installStepHTML(2, "或者打开浏览器菜单", "选择「安装旅行否姐…」或「安装应用」。")}
          ${installStepHTML(3, "确认安装", "安装后，桌面或启动台会出现旅行否姐的图标。")}
        </ol>
        <div class="install-actions">
          <button class="btn btn-ghost" type="button" data-action="close-install">知道了</button>
        </div>
        <p class="install-note">想装在手机上？在手机上打开一个 HTTPS 地址后，重复这里的安装步骤即可。</p>`;
    }

    installCard.innerHTML = `
      <button class="modal-close" type="button" data-action="close-install" aria-label="关闭安装说明">
        <svg class="icon" aria-hidden="true"><use href="#icon-close"/></svg>
      </button>
      <header class="install-head">
        <span class="install-app-icon"><img src="/assets/icons/icon-192.png" alt="" width="64" height="64"></span>
        <div>
          <span class="eyebrow">INSTALL THE APP</span>
          <h2 id="installTitle">把否姐装成 App</h2>
          <p>从主屏幕直接打开，像独立的小软件一样全屏使用。在线旅行和旅人广场仍然需要联网。</p>
        </div>
      </header>
      <div class="install-body">${body}</div>`;
  }

  function openInstallDialog() {
    if (!installDialog || !installCard) return;
    if (isStandaloneMode()) {
      toast("你现在已经在 App 模式里使用旅行否姐了。");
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
        toast("正在把否姐装到设备上…");
        if (installDialog.open) installDialog.close();
      } else {
        toast("好，稍后可以再点「安装 App」重试。");
        if (installDialog.open) renderInstallDialog();
      }
    } catch (error) {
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
        toast("地址已复制，可以发给手机打开。");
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
    if (copied) toast("地址已复制，可以发给手机打开。");
    else toast("复制失败了，请手动复制地址栏里的链接。", "error");
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error) => {
      // 安装类功能失败不应该影响游戏本体，因此只记录警告。
      console.warn("[pwa] Service Worker 注册失败：", error.message);
    });
  }

  /* ------------------------------------------------------------------ */
  /* 事件绑定                                                            */
  /* ------------------------------------------------------------------ */

  async function handleAction(action, target) {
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
      case "open-photo-upload":
        openPhotoUploadDialog();
        break;
      case "close-photo-upload":
        if (photoDialog.open) photoDialog.close();
        break;
      case "choose-photo":
        if (photoFileInput) photoFileInput.click();
        break;
      case "submit-photo-upload":
        await submitPhotoUpload();
        break;
      case "open-home-settings":
        openHomeSettingsDialog();
        break;
      case "close-home-settings":
        if (homeDialog.open) homeDialog.close();
        break;
      case "fill-default-home":
        fillDefaultHome();
        break;
      case "save-home":
        await saveHomeSettings();
        break;
      case "start-trip":
        await startTrip();
        break;
      case "collect-garden":
        await collectGarden();
        break;
      case "like":
        await likePost(target);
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
        await installNow();
        break;
      case "copy-url":
        await copyCurrentUrl();
        break;
      case "retry-wall":
        await loadWall({ force: true });
        break;
      case "retry-friends":
      case "refresh-friends":
        await loadFriends({ force: true });
        break;
      case "copy-friend-code":
        await copyOwnFriendCode();
        break;
      case "visit-friend":
        await openFriendVisit(target.dataset.code, target.dataset.name);
        break;
      case "close-friend-visit":
        state.friendVisit = null;
        if (state.tab === "friends") {
          renderView();
          if (state.friendsLoaded) loadFriends({ force: true, silent: true });
        }
        break;
      case "refresh-friend-visit":
      case "retry-friend-visit":
        await refreshFriendVisit();
        break;
      case "open-account":
        openAccountDialog();
        break;
      case "close-account":
        if (accountDialog.open) accountDialog.close();
        break;
      case "auth-mode":
        switchAuthMode(target.dataset.mode);
        break;
      case "logout":
        await logoutAccount();
        break;
      default:
        break;
    }
  }

  function onDocumentClick(event) {
    const tabTarget = event.target.closest("[data-tab]");
    if (tabTarget) {
      event.preventDefault();
      switchTab(tabTarget.dataset.tab);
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

    if (!authChannel && "BroadcastChannel" in window) {
      try {
        authChannel = new BroadcastChannel("foujie-auth");
        authChannel.addEventListener("message", (event) => {
          if (event.data && event.data.type === "auth-changed") window.location.reload();
        });
      } catch {
        authChannel = null;
      }
    }

    document.addEventListener("submit", async (event) => {
      const authForm = event.target.closest("form[data-auth-form]");
      if (authForm) {
        event.preventDefault();
        await submitAuthForm(authForm);
        return;
      }
      const friendForm = event.target.closest("form[data-friend-form]");
      if (!friendForm) return;
      event.preventDefault();
      await addFriendByCode(friendForm);
    });

    document.addEventListener("input", (event) => {
      if (event.target && event.target.id === "friendCodeInput") {
        state.friendAddCode = normalizeFriendCode(event.target.value);
      }
    });

    soundToggle.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      Sound.enabled = state.soundEnabled;
      safeSet(STORAGE_SOUND, state.soundEnabled ? "on" : "off");
      updateSoundButton();
      if (state.soundEnabled) Sound.play("tap");
      toast(state.soundEnabled ? "音效已开启。" : "音效已关闭。");
    });

    photoFileInput.addEventListener("change", async (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      if (file) await handlePhotoFilePicked(file);
    });

    [packDialog, returnDialog, installDialog, accountDialog, photoDialog, homeDialog].forEach((dialog) => {
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) dialog.close();
      });
    });

    returnDialog.addEventListener("close", () => {
      markCardSeen(state.currentReturnId || returnCard.dataset.cardId);
      state.currentReturnId = null;
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && state.booted) refreshBootstrap({ silent: true });
    });

    window.addEventListener("online", () => {
      if (state.booted) refreshBootstrap({ silent: true });
      else if (bootRetry && !bootRetry.hidden) loadApp();
    });

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      updateInstallButtonUI();
      if (installDialog && installDialog.open) renderInstallDialog();
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      updateInstallButtonUI();
      if (installDialog && installDialog.open) installDialog.close();
      Sound.play("return");
      toast("安装完成，去主屏幕找「旅行否姐」吧。");
    });

    bootRetry.addEventListener("click", () => loadApp());

    if (window.matchMedia) {
      const standaloneMedia = window.matchMedia("(display-mode: standalone)");
      if (typeof standaloneMedia.addEventListener === "function") {
        standaloneMedia.addEventListener("change", updateInstallButtonUI);
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 启动                                                                */
  /* ------------------------------------------------------------------ */

  function hideBootScreen() {
    if (!bootScreen) return;
    bootScreen.classList.add("is-hidden");
    window.setTimeout(() => {
      if (bootScreen.parentNode) bootScreen.remove();
    }, 700);
  }

  function showBootError(message) {
    if (bootMessage) bootMessage.textContent = message;
    if (bootRetry) bootRetry.hidden = false;
    if (bootScreen) bootScreen.classList.add("is-error");
  }

  function initialTab() {
    const hash = window.location.hash.replace("#", "");
    return TABS.includes(hash) ? hash : "home";
  }

  async function loadApp() {
    if (bootLoading) return;
    bootLoading = true;
    if (!state.guestId) state.guestId = getGuestId();
    if (!state.playerId) state.playerId = state.guestId;
    if (bootRetry) bootRetry.hidden = true;
    if (bootScreen) bootScreen.classList.remove("is-error");
    if (bootMessage) bootMessage.textContent = "正在推开小屋的门…";

    try {
      const payload = await fetchBootstrap();
      applyPayload(payload);
      loadSeenForCurrentPlayer();
      if (tickTimer) window.clearInterval(tickTimer);
      state.booted = true;

      state.tab = initialTab();
      activateTabUI(state.tab);
      if (state.tab === "plaza") setPlazaDot(false);
      if (state.tab === "friends") setFriendsDot(false);
      renderView({ animate: false });
      hideBootScreen();

      window.setTimeout(() => {
        reconcileReturns();
      }, 520);

      if (!eventSource) connectStream();
      tickTimer = window.setInterval(clockTick, 250);
      if (state.tab === "plaza") loadWall();
      if (state.tab === "friends") loadFriends();
      window.setTimeout(consumeFlash, 650);
    } catch (error) {
      const offline = window.navigator.onLine === false || error.code === "NETWORK_ERROR";
      showBootError(offline
        ? "现在没有网络。旅行和旅人广场需要联网，连上网络后再点一次「再试一次」。"
        : error.message || "小屋的门暂时打不开，请稍后再试。");
      Sound.play("error");
    } finally {
      bootLoading = false;
    }
  }

  function init() {
    state.guestId = getGuestId();
    state.playerId = state.guestId;
    state.soundEnabled = safeGet(STORAGE_SOUND) !== "off";
    Sound.enabled = state.soundEnabled;
    updateSoundButton();
    updateInstallButtonUI();
    updateAccountUI();
    wireStaticEvents();
    registerServiceWorker();
    loadApp();
  }

  init();
})();
