/**
 * 认证模块：无第三方依赖的 Token（HMAC-SHA256 签名）与密码哈希（scrypt）
 */
const crypto = require('node:crypto');
const { getSetting, setSetting } = require('./db');

const TOKEN_TTL = 7 * 24 * 3600 * 1000; // 7 天

function getSecret() {
  let secret = getSetting('secret');
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    setSetting('secret', secret);
  }
  return secret;
}

function createToken(userId, username) {
  const payload = { uid: userId, username, exp: Date.now() + TOKEN_TTL };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, user) {
  if (!user) return false;
  const hash = Buffer.from(hashPassword(String(password ?? ''), user.salt), 'hex');
  const stored = Buffer.from(user.password_hash, 'hex');
  if (hash.length !== stored.length) return false;
  return crypto.timingSafeEqual(hash, stored);
}

module.exports = { createToken, verifyToken, hashPassword, verifyPassword };
