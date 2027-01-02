"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = __dirname;
const staticDir = path.join(root, "static");
const distDir = path.join(root, "dist");
const appVersion = readJSON(path.join(root, "package.json")).version;

const EDITIONS = [
  {
    key: "desktop",
    label: "电脑版",
    manifestName: "旅行否姐 · 电脑版",
    note: "电脑版：浏览器打开，或使用 Chrome / Edge 的「安装 App」把否姐放到桌面。"
  },
  {
    key: "mobile",
    label: "手机版",
    manifestName: "旅行否姐 · 手机版",
    note: "手机版：浏览器打开后，用「添加到主屏幕」或「安装应用」装到手机桌面。"
  }
];

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function writeJSON(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function writeStaticConfig() {
  const config = readJSON(path.join(root, "data", "game-data.json"));
  fs.writeFileSync(
    path.join(staticDir, "game-data.js"),
    `window.FOUJIE_CONFIG = ${JSON.stringify(config, null, 2)};\n`
  );
}

function writeLanding() {
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#1f473d">
  <title>旅行否姐 · 单机版</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      font-family: "Noto Serif SC", "Songti SC", serif;
      color: #263b32;
      background:
        radial-gradient(1000px 600px at 80% 0%, rgba(225, 178, 94, 0.25), transparent 60%),
        linear-gradient(145deg, #f7efdf, #e8f0e6);
    }
    main { width: min(860px, 100%); text-align: center; }
    .eyebrow { color: #a45f3d; font: 700 11px/1.4 ui-sans-serif, system-ui, sans-serif; letter-spacing: .18em; }
    h1 { margin: 10px 0 12px; font-size: clamp(38px, 8vw, 72px); line-height: 1.05; letter-spacing: .04em; }
    p { margin: 0 auto 28px; max-width: 560px; color: #61716a; line-height: 1.85; }
    .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
    a {
      display: block;
      padding: 26px 22px;
      border: 1px solid rgba(31, 71, 61, 0.16);
      border-radius: 24px;
      text-align: left;
      text-decoration: none;
      color: inherit;
      background: rgba(255, 250, 240, 0.76);
      box-shadow: 0 16px 38px rgba(48, 38, 24, 0.11);
      transition: transform .2s ease, background .2s ease;
    }
    a:hover { transform: translateY(-3px); background: #fffaf0; }
    a strong { display: block; margin-bottom: 5px; font-size: 26px; color: #1f473d; }
    a span { color: #6b7b73; font-size: 13px; line-height: 1.65; }
    .ios-note {
      max-width: 620px;
      margin: 18px auto 0;
      padding: 12px 16px;
      border: 1px solid rgba(31, 71, 61, 0.12);
      border-radius: 16px;
      color: #61716a;
      background: rgba(255, 250, 240, 0.8);
      font: 13px/1.7 ui-sans-serif, system-ui, sans-serif;
      text-align: left;
    }
    footer { margin-top: 22px; color: #8a9790; font: 12px/1.7 ui-sans-serif, system-ui, sans-serif; }
    @media (max-width: 640px) { .cards { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <main>
    <span class="eyebrow">SINGLE PLAYER · OFFLINE</span>
    <h1>旅行否姐</h1>
    <p>不需要登录，也没有广场和好友。选一个版本开始：电脑版适合装到桌面上的独立窗口，手机版适合添加到主屏幕，Android 也可以直接下载安装包 APK。</p>
    <div class="cards">
      <a href="./desktop/"><strong>电脑版</strong><span>用 Chrome / Edge 打开，也可以安装成桌面 App。</span></a>
      <a href="./mobile/"><strong>手机版</strong><span>用手机浏览器打开，添加到主屏幕使用。</span></a>
      <a data-apk-card href="https://github.com/1fengman/-/releases/latest/download/travel-foujie-android.apk" target="_blank" rel="noopener"><strong>Android APK</strong><span>下载后传到 Android 手机安装；iPhone 请用手机版添加到主屏幕。</span></a>
    </div>
    <p class="ios-note" id="iosInstallNote" hidden>iPhone / iPad 不能安装 APK。请点上面的「手机版」，用 Safari 打开后选择「分享 → 添加到主屏幕」。</p>
    <footer>电脑版、手机版和 Android 安装包是同一套单机玩法，进度只保存在当前设备里。当前版本 v${appVersion}。</footer>
  </main>
  <script>
    (function () {
      var ua = navigator.userAgent || "";
      var iOS = /iPhone|iPad|iPod/i.test(ua)
        || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (!iOS) return;
      document.querySelectorAll("[data-apk-card]").forEach(function (node) { node.remove(); });
      var note = document.getElementById("iosInstallNote");
      if (note) note.hidden = false;
    })();
  </script>
</body>
</html>`;
  fs.writeFileSync(path.join(distDir, "index.html"), html);
}

function build() {
  writeStaticConfig();
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });
  const manifest = readJSON(path.join(staticDir, "manifest.webmanifest"));

  for (const edition of EDITIONS) {
    const out = path.join(distDir, edition.key);
    fs.cpSync(staticDir, out, { recursive: true });
    fs.writeFileSync(
      path.join(out, "edition.js"),
      `window.FOUJIE_EDITION = ${JSON.stringify({ key: edition.key, label: edition.label })};\n`
    );
    const swFile = path.join(out, "sw.js");
    const swSource = fs.readFileSync(swFile, "utf8").replace(
      /const CACHE_VERSION = "[^"]+";/,
      `const CACHE_VERSION = "v${appVersion}";`
    );
    fs.writeFileSync(swFile, swSource);
    writeJSON(path.join(out, "manifest.webmanifest"), {
      ...manifest,
      name: edition.manifestName,
      short_name: "旅行否姐"
    });
    fs.writeFileSync(
      path.join(out, "使用说明.txt"),
      [
        `旅行否姐 · ${edition.label}`,
        "",
        "这是一个纯静态单机 App：不需要服务器、登录、广场或好友。",
        "把本文件夹里的所有文件上传到任意静态托管（或直接放到 HTTP 站点根目录）即可。",
        "",
        edition.note,
        "",
        "进度保存在当前浏览器 localStorage 的 foujie-single 中。",
        "更新时只替换静态文件，不要更换访问域名，也不需要清理浏览器数据，旧进度会继续读取。",
        "",
        "如果浏览器清除了站点数据，单机进度也会被清除；重要进度请使用浏览器自身的备份功能。"
      ].join("\n")
    );
  }

  writeLanding();
  console.log(`static builds ready: desktop, mobile -> ${distDir}`);
}

build();
