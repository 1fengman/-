/**
 * 旅行否姐 · Service Worker
 *
 * 让安装后的 App 在断网时也能打开小屋外壳（HTML/CSS/JS/插画/图标）；
 * 旅行、三叶草、广场等在线玩法仍然需要连接服务器。
 *
 * 策略：
 * - 页面导航：网络优先，失败时回退到缓存的 index.html；
 * - 静态资源：先用缓存秒开，同时在后台向网络更新缓存；
 * - /api/ 与 /sw.js 永远不经过缓存。
 */
"use strict";

const CACHE_VERSION = "foujie-shell-v7";
const CACHE_NAME = `foujie-${CACHE_VERSION}`;
const INDEX_URL = "/index.html";

const APP_SHELL = [
  "/",
  "/index.html",
  "/css/style.css",
  "/js/app.js",
  "/js/scenes.js",
  "/manifest.webmanifest",
  "/assets/room.svg",
  "/assets/paper.svg",
  "/assets/favicon.svg",
  "/assets/1798634192713.png",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/icons/icon-maskable-512.png",
  "/assets/icons/apple-touch-icon.png",
  "/assets/icons/favicon-32.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async (url) => {
      try {
        await cache.add(new Request(url, { cache: "reload" }));
      } catch (error) {
        // 某个资源缺失不应该阻止整个 Service Worker 安装；离线时会按需回退。
        console.warn("[sw] 预缓存失败：", url, error.message);
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

async function handleNavigation(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      cache.put(INDEX_URL, response.clone()).catch(() => {});
      return response;
    }
    const cached = await cache.match(INDEX_URL);
    return cached || response;
  } catch {
    const cached = await cache.match(INDEX_URL);
    if (cached) return cached;
    return new Response(
      `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>旅行否姐</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1f473d;color:#f7ead5;font-family:system-ui,sans-serif;text-align:center"><div><h1 style="font-family:serif;font-size:34px;letter-spacing:.1em">旅行否姐</h1><p style="opacity:.75">现在没有网络，请联网后再打开一次。</p></div></body></html>`,
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}

async function handleAsset(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const fresh = await network;
  if (fresh) return fresh;
  return new Response("", { status: 504, statusText: "Offline" });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request, event));
});
