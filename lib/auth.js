"use strict";

/**
 * 账户密码与会话工具。
 * 密码只保存 scrypt 派生值和随机盐，不保存明文；会话使用 HttpOnly Cookie，
 * 服务端持久化的则是会话令牌的 SHA-256 摘要。
 */

const crypto = require("node:crypto");

const { GameError } = require("./game");

const USERNAME_PATTERN = /^[\p{L}\p{N}_]{2,20}$/u;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 72;
const SESSION_COOKIE_NAME = "foujie_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const SCRYPT_OPTIONS = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024
};

function normalizeUsername(value) {
  return String(value ?? "").normalize("NFKC").trim();
}

function usernameKeyOf(value) {
  return normalizeUsername(value).toLowerCase();
}

function validateUsername(value) {
  const username = normalizeUsername(value);
  if (!USERNAME_PATTERN.test(username)) {
    throw new GameError(400, "BAD_USERNAME", "账户名需要 2～20 位中文、字母、数字或下划线。");
  }
  return username;
}

function validatePassword(value) {
  if (typeof value !== "string") {
    throw new GameError(400, "BAD_PASSWORD", "密码需要 6～72 位。");
  }
  const length = Array.from(value).length;
  if (length < PASSWORD_MIN || length > PASSWORD_MAX) {
    throw new GameError(400, "BAD_PASSWORD", "密码需要 6～72 位。");
  }
  return value;
}

function derivePassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, SCRYPT_OPTIONS, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await derivePassword(password, salt);
  return {
    passwordSalt: salt.toString("hex"),
    passwordHash: derived.toString("hex")
  };
}

async function verifyPassword(password, account) {
  if (!account || !account.passwordSalt || !account.passwordHash) return false;
  try {
    const salt = Buffer.from(account.passwordSalt, "hex");
    const expected = Buffer.from(account.passwordHash, "hex");
    const derived = await derivePassword(password, salt);
    return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

function createSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashSessionToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function parseCookies(header) {
  const cookies = {};
  for (const part of String(header || "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    let value = part.slice(index + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      /* 保持原始值 */
    }
    cookies[name] = value;
  }
  return cookies;
}

function readCookie(req, name = SESSION_COOKIE_NAME) {
  return parseCookies(req.headers.cookie)[name] || null;
}

function isSecureRequest(req) {
  const forwarded = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return forwarded === "https" || Boolean(req.socket && req.socket.encrypted);
}

function sessionCookie(req, token, ttlMs = SESSION_TTL_MS) {
  const maxAge = Math.floor(ttlMs / 1000);
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isSecureRequest(req) ? "; Secure" : ""}`;
}

function clearSessionCookie(req) {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isSecureRequest(req) ? "; Secure" : ""}`;
}

module.exports = {
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  normalizeUsername,
  usernameKeyOf,
  validateUsername,
  validatePassword,
  hashPassword,
  verifyPassword,
  createSessionToken,
  hashSessionToken,
  parseCookies,
  readCookie,
  sessionCookie,
  clearSessionCookie
};
