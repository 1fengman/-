"use strict";

/**
 * 明信片照片上传的校验工具。
 * 只接受 JPG / PNG / WebP 三种二进制图片，拒绝 SVG（避免把 HTML/脚本伪装成图片）
 * 以及内容与声明格式不一致的文件。
 */

const { GameError } = require("./game");

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_PHOTO_BODY_BYTES = 6 * 1024 * 1024;

const TYPES = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" }
};

function detectImageType(buffer) {
  if (buffer.length >= 8
    && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a) {
    return TYPES.png;
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return TYPES.jpeg;
  }
  if (buffer.length >= 12
    && buffer.subarray(0, 4).toString("ascii") === "RIFF"
    && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return TYPES.webp;
  }
  return null;
}

function decodeImageDataUrl(dataUrl) {
  if (typeof dataUrl !== "string") {
    throw new GameError(400, "PHOTO_REQUIRED", "没有收到照片内容。");
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    throw new GameError(415, "PHOTO_TYPE", "只支持 JPG、PNG、WebP 格式的照片。");
  }
  const declaredMime = match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length < 32) {
    throw new GameError(400, "PHOTO_EMPTY", "照片内容看起来是空的。");
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new GameError(413, "PHOTO_TOO_LARGE", "照片太大了，请选一张小于 4MB 的图片。");
  }
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new GameError(415, "PHOTO_CONTENT", "这个文件不是可识别的 JPG、PNG 或 WebP 图片。");
  }
  if (detected.mime !== declaredMime) {
    throw new GameError(415, "PHOTO_CONTENT", "照片内容和声明的格式不一致，请重新选择图片。");
  }
  return {
    buffer,
    mime: detected.mime,
    ext: detected.ext
  };
}

module.exports = {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_BODY_BYTES,
  TYPES,
  detectImageType,
  decodeImageDataUrl
};
