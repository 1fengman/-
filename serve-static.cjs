"use strict";

/**
 * 只用于本机预览静态构建，不参与线上部署。
 * 正式使用只需要 dist 里的文件，不需要这个 Node 脚本。
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "dist");
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "0.0.0.0";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8"
};

http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname);
  } catch {
    res.writeHead(400);
    res.end("bad request");
    return;
  }
  let file = path.join(root, pathname);
  if (pathname.endsWith("/")) file = path.join(file, "index.html");
  if (!file.startsWith(root + path.sep) && file !== root) {
    res.writeHead(403);
    res.end("forbidden");
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    if (stat.isDirectory()) {
      res.writeHead(302, { Location: `${req.url.replace(/\/?$/, "/")}` });
      res.end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(file).pipe(res);
  });
}).listen(port, host, () => {
  console.log(`static preview: http://${host}:${port}/`);
});
