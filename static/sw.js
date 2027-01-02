/**
 * 旅行否姐 · 单机版 Service Worker
 *
 * 所有页面、脚本、插画和图标都会预缓存；离线时也能打开小屋、
 * 翻开手账、给否姐换立绘装饰。
 */
"use strict";

const CACHE_VERSION = "v1";
const SCOPE_KEY = new URL("./", self.location.href).pathname
  .replace(/[^a-z0-9]+/gi, "-")
  .replace(/^-+|-+$/g, "") || "root";
const CACHE_NAME = `foujie-static-${SCOPE_KEY}-${CACHE_VERSION}`;
const INDEX_URL = "./index.html";

const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./theme.css",
  "./game-data.js",
  "./scenes.js",
  "./decorations.js",
  "./characters.js",
  "./engine.js",
  "./edition.js",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/room.svg",
  "./assets/paper.svg",
  "./assets/favicon.svg",
  "./assets/1798634192713.png",
  "./assets/characters/coral.png",
  "./assets/characters/mint.png",
  "./assets/characters/yiyuyu.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-maskable-512.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/favicon-32.png",
  "./assets/screenshots/home-wide.png",
  "./assets/screenshots/home-narrow.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async (url) => {
      try {
        await cache.add(new Request(url, { cache: "reload" }));
      } catch (error) {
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
      `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>旅行否姐</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#1f473d;color:#f7ead5;font-family:system-ui,sans-serif;text-align:center"><div><h1 style="font-family:serif;font-size:34px;letter-spacing:.1em">旅行否姐</h1><p style="opacity:.75">离线缓存还没准备好，请联网后再打开一次。</p></div></body></html>`,
      { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}

async function handleAsset(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response && response.ok) await cache.put(request, response.clone());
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
  if (url.pathname.endsWith("/sw.js")) return;
  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request));
    return;
  }
  event.respondWith(handleAsset(request, event));
});
