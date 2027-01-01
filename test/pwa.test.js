"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { createTravelServer } = require("../server");

function pngSize(buffer) {
  assert.equal(buffer.subarray(1, 4).toString("ascii"), "PNG", "文件应当是真正的 PNG");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test("PWA 清单与图标：可安装所需字段齐全，声明的资源全部可访问", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "foujie-pwa-"));
  const app = createTravelServer({ dataFile: path.join(directory, "store.json"), tickMs: 100, quiet: true });
  await app.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${app.address.port}`;
  t.after(async () => {
    await app.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const manifestResponse = await fetch(`${base}/manifest.webmanifest`);
  assert.equal(manifestResponse.status, 200);
  assert.match(manifestResponse.headers.get("content-type"), /application\/manifest\+json/);
  const manifest = await manifestResponse.json();

  assert.equal(manifest.name, "旅行否姐");
  assert.equal(manifest.short_name, "旅行否姐");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.id, "/");
  assert.equal(manifest.theme_color, "#1f473d");
  assert.ok(Array.isArray(manifest.icons));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable" && icon.sizes === "512x512"));
  assert.ok(manifest.shortcuts.length >= 2);
  assert.ok(manifest.shortcuts.some((shortcut) => shortcut.url === "/#plaza"));
  assert.ok(manifest.shortcuts.some((shortcut) => shortcut.url === "/#friends"));

  for (const icon of manifest.icons) {
    const response = await fetch(`${base}${icon.src}`);
    assert.equal(response.status, 200, `${icon.src} 应当存在`);
    assert.equal(response.headers.get("content-type"), "image/png");
    const size = pngSize(Buffer.from(await response.arrayBuffer()));
    assert.equal(`${size.width}x${size.height}`, icon.sizes, `${icon.src} 的尺寸要与清单一致`);
  }

  for (const screenshot of manifest.screenshots) {
    const response = await fetch(`${base}${screenshot.src}`);
    assert.equal(response.status, 200, `${screenshot.src} 应当存在`);
    assert.equal(response.headers.get("content-type"), "image/png");
    const size = pngSize(Buffer.from(await response.arrayBuffer()));
    assert.equal(`${size.width}x${size.height}`, screenshot.sizes, `${screenshot.src} 的尺寸要与清单一致`);
  }

  const appleTouchIcon = await fetch(`${base}/assets/icons/apple-touch-icon.png`);
  assert.equal(appleTouchIcon.status, 200);
  assert.equal(pngSize(Buffer.from(await appleTouchIcon.arrayBuffer())).width, 180);

  const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"), "utf8");
  assert.match(html, /rel="manifest"/);
  assert.match(html, /rel="apple-touch-icon"/);
  assert.match(html, /name="apple-mobile-web-app-capable"/);
  assert.match(html, /name="theme-color"/);
  assert.match(html, /id="installButton"/);
  assert.match(html, /id="installDialog"/);
  assert.match(html, /id="icon-install"/);
});

test("Service Worker：安装后离线外壳所需的资源都在预缓存列表里", async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "foujie-sw-"));
  const app = createTravelServer({ dataFile: path.join(directory, "store.json"), tickMs: 100, quiet: true });
  await app.listen(0, "127.0.0.1");
  const base = `http://127.0.0.1:${app.address.port}`;
  t.after(async () => {
    await app.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const response = await fetch(`${base}/sw.js`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /javascript/);
  assert.equal(response.headers.get("service-worker-allowed"), "/");
  const source = await response.text();

  assert.match(source, /addEventListener\("install"/);
  assert.match(source, /addEventListener\("activate"/);
  assert.match(source, /addEventListener\("fetch"/);
  assert.match(source, /caches\.open/);
  assert.match(source, /skipWaiting/);
  assert.match(source, /startsWith\("\/api\/"\)/);

  const shellMatch = source.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  assert.ok(shellMatch, "找不到 APP_SHELL");
  const shellUrls = Array.from(shellMatch[1].matchAll(/"([^"]+)"/g)).map((match) => match[1]);
  assert.ok(shellUrls.includes("/index.html"));
  assert.ok(shellUrls.includes("/css/style.css"));
  assert.ok(shellUrls.includes("/js/app.js"));
  assert.ok(shellUrls.some((url) => url.endsWith("1798634192713.png")));
  assert.ok(!shellUrls.some((url) => url.startsWith("/api/")));

  for (const shellUrl of shellUrls) {
    const resource = await fetch(`${base}${shellUrl}`);
    assert.equal(resource.status, 200, `离线预缓存资源 ${shellUrl} 应当可以访问`);
  }

  const appSource = fs.readFileSync(path.join(__dirname, "..", "public", "js", "app.js"), "utf8");
  assert.match(appSource, /serviceWorker\.register\("\/sw\.js"/);
  assert.match(appSource, /beforeinstallprompt/);
  assert.match(appSource, /appinstalled/);
  assert.match(appSource, /display-mode: standalone/);
});
