'use strict';
// Kernlogik des Nexpt-2FA-Gates. Nur Node-Standardbibliothek.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

// ---------- Base32 (RFC 4648, ohne Padding) ----------
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0, value = 0; const out = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Ungültiges Base32');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

// ---------- TOTP (RFC 6238, SHA1) ----------
const PERIOD = 30;
function hotp(secret, counter, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secret).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}
function totpAt(secret, unixSeconds, digits = 6) {
  return hotp(secret, Math.floor(unixSeconds / PERIOD), digits);
}
function safeEqualStr(a, b) {
  const ba = Buffer.from(String(a)), bb = Buffer.from(String(b));
  if (ba.length !== bb.length) { crypto.timingSafeEqual(ba, ba); return false; }
  return crypto.timingSafeEqual(ba, bb);
}
/** Prüft einen 6-stelligen Code im Fenster ±1. Gibt den Zeitschritt zurück oder null. Schritte <= lastStep gelten als Replay. */
function verifyTotp(secret, code, nowMs, lastStep = -1, window = 1) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const cur = Math.floor(nowMs / 1000 / PERIOD);
  let hit = null;
  for (let s = cur - window; s <= cur + window; s++) {
    const ok = safeEqualStr(hotp(secret, s), code); // kein frühes Beenden
    if (ok && s > lastStep && (hit === null || s > hit)) hit = s;
  }
  return hit;
}

// ---------- Wiederherstellungscodes ----------
const RC_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
function newRecoveryCode() {
  const part = () => Array.from({ length: 5 }, () => RC_ALPHABET[crypto.randomInt(RC_ALPHABET.length)]).join('');
  return `${part()}-${part()}`;
}
function normalizeRecovery(input) {
  const s = String(input).trim().toLowerCase().replace(/\s+/g, '');
  const m = /^([a-z0-9]{5})-?([a-z0-9]{5})$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : null;
}
// Codes haben ~49 Bit Zufall und werden durch Rate-Limit geschützt; moderate Kosten halten den Dienst reaktionsschnell.
const SCRYPT = { N: 4096, r: 8, p: 1 };
const scryptAsync = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 32, SCRYPT, (e, k) => (e ? rej(e) : res(k))));
function hashRecovery(code, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const hash = crypto.scryptSync(code, salt, 32, SCRYPT);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}
function makeRecoverySet(n = 10) {
  const codes = Array.from({ length: n }, newRecoveryCode);
  return { codes, hashed: codes.map((c) => hashRecovery(c)) };
}
/** Gibt den Index des passenden Codes zurück oder -1. Läuft immer über alle Einträge (asynchron, blockiert den Server nicht). */
async function matchRecovery(list, input) {
  const norm = normalizeRecovery(input);
  const code = norm || 'xxxxx-xxxxx-invalid';
  const hashes = await Promise.all(list.map((e) => scryptAsync(code, Buffer.from(e.salt, 'hex'))));
  let idx = -1;
  hashes.forEach((h, i) => { if (crypto.timingSafeEqual(h, Buffer.from(list[i].hash, 'hex')) && norm) idx = i; });
  return idx;
}

// ---------- Cookie ----------
function b64u(buf) { return Buffer.from(buf).toString('base64url'); }
function signCookie(key, payload) {
  const body = b64u(JSON.stringify(payload));
  const mac = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${mac}`;
}
/** Gibt das Payload zurück oder null (Signatur, Format, Ablauf, Generation). */
function parseCookie(key, value, nowMs, generation) {
  if (typeof value !== 'string' || value.length > 512) return null;
  const parts = value.split('.');
  if (parts.length !== 2) return null;
  const mac = crypto.createHmac('sha256', key).update(parts[0]).digest();
  let given;
  try { given = Buffer.from(parts[1], 'base64url'); } catch { return null; }
  if (given.length !== mac.length || !crypto.timingSafeEqual(given, mac)) return null;
  let p;
  try { p = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return null; }
  if (!p || typeof p.exp !== 'number' || typeof p.sid !== 'string' || p.gen !== generation) return null;
  if (p.exp * 1000 <= nowMs) return null;
  return p;
}
function readCookieHeader(header, name) {
  if (!header) return null;
  for (const part of String(header).split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

// ---------- Open-Redirect-Filter ----------
function safeNext(next) {
  const dflt = '/admin-center/';
  if (typeof next !== 'string' || next.length > 500) return dflt;
  if (/[\u0000- \u007f\\]/.test(next)) return dflt;
  if (!(next.startsWith('/ghost/') || next.startsWith('/admin-center/'))) return dflt;
  if (next.includes('//')) return dflt;
  return next;
}

// ---------- Brute-Force-Bremse ----------
const LIMITS = { ipMax: 5, ipWindow: 15 * 60e3, globalMax: 20, globalWindow: 3600e3, maxIps: 5000 };
class RateLimiter {
  constructor(data, limits = LIMITS) { this.d = data; this.l = limits; if (!this.d.ips) this.d.ips = {}; if (!this.d.global) this.d.global = []; }
  prune(now) {
    for (const ip of Object.keys(this.d.ips)) {
      this.d.ips[ip] = this.d.ips[ip].filter((t) => now - t < this.l.ipWindow);
      if (!this.d.ips[ip].length) delete this.d.ips[ip];
    }
    this.d.global = this.d.global.filter((t) => now - t < this.l.globalWindow);
  }
  /** Sekunden bis zur Freigabe oder 0. */
  blockedFor(ip, now) {
    this.prune(now);
    let wait = 0;
    const a = this.d.ips[ip] || [];
    if (a.length >= this.l.ipMax) wait = Math.max(wait, a[a.length - this.l.ipMax] + this.l.ipWindow - now);
    const g = this.d.global;
    if (g.length >= this.l.globalMax) wait = Math.max(wait, g[g.length - this.l.globalMax] + this.l.globalWindow - now);
    return wait > 0 ? Math.ceil(wait / 1000) : 0;
  }
  fail(ip, now) {
    (this.d.ips[ip] ||= []).push(now);
    this.d.global.push(now);
    if (Object.keys(this.d.ips).length > this.l.maxIps) { // Speicher begrenzen: älteste Einträge verwerfen
      const sorted = Object.entries(this.d.ips).sort((x, y) => x[1][x[1].length - 1] - y[1][y[1].length - 1]);
      for (const [k] of sorted.slice(0, 500)) delete this.d.ips[k];
    }
  }
}

// ---------- State-Datei ----------
class Store {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'state.json');
    this.keyFile = path.join(dir, 'cookie.key');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    this.mtime = -1;
    this.state = this.fresh();
    this.key = this.loadKey();
    this.reload(true);
  }
  fresh() { return { version: 1, secret: null, enrolledAt: null, lastStep: -1, generation: 1, recovery: [], lastLogin: null, limits: { ips: {}, global: [] }, enrollLimits: { ips: {}, global: [] }, enrollToken: null, pendingEnrollment: null }; }
  loadKey() {
    try { const k = fs.readFileSync(this.keyFile); if (k.length >= 32) return k; } catch { /* neu erzeugen */ }
    const k = crypto.randomBytes(32);
    fs.writeFileSync(this.keyFile, k, { mode: 0o600 });
    fs.chmodSync(this.keyFile, 0o600);
    return k;
  }
  /** Lädt von Platte, wenn die Datei extern (CLI) geändert wurde. Sperren im Speicher bleiben erhalten. */
  reload(force = false) {
    let st;
    try { st = fs.statSync(this.file); } catch { if (force) this.mtime = -1; return; }
    if (!force && st.mtimeMs === this.mtime) return;
    const disk = JSON.parse(fs.readFileSync(this.file, 'utf8'));
    const prev = this.state;
    this.state = { ...this.fresh(), ...disk };
    // Sperren im Speicher bleiben erhalten, ausser die CLI hat sie per `unlock` (limitsEpoch) bewusst geleert.
    if (!force && (prev.limitsEpoch || 0) === (this.state.limitsEpoch || 0)) this.state.limits = prev.limits;
    this.mtime = st.mtimeMs;
  }
  save() {
    const tmp = `${this.file}.${process.pid}.tmp`;
    const fd = fs.openSync(tmp, 'w', 0o600);
    try { fs.writeSync(fd, JSON.stringify(this.state, null, 2)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, this.file);
    this.mtime = fs.statSync(this.file).mtimeMs;
  }
}


// ---------- Einrichtungslink (Web-Enrollment, nur per CLI auslösbar) ----------
const ENROLL = { defaultTtl: 600, minTtl: 60, maxTtl: 1800, maxAttempts: 5 };
const sha256hex = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
/** Erzeugt ein Token (32 Byte). Im State liegt nur der Hash. */
function newEnrollToken(ttlSec, nowMs) {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, record: { hash: sha256hex(token), createdAt: nowMs, expiresAt: nowMs + ttlSec * 1000, attempts: 0 } };
}
/** Konstante Zeit über den Hash; false bei fehlendem, abgelaufenem oder verbrauchtem Token. */
function enrollTokenValid(state, token, nowMs) {
  const rec = state.enrollToken;
  const given = sha256hex(typeof token === 'string' && token.length <= 200 ? token : '');
  const same = safeEqualStr(given, rec && rec.hash ? rec.hash : '0'.repeat(64));
  return !!(rec && same && typeof rec.expiresAt === 'number' && rec.expiresAt > nowMs && (rec.attempts || 0) < ENROLL.maxAttempts);
}
function otpauthUri(secret, account) {
  return `otpauth://totp/Nexpt:${encodeURIComponent(account)}?secret=${secret}&issuer=Nexpt&period=30&digits=6&algorithm=SHA1`;
}
/** QR als Inline-SVG (Matrix aus dem Encoder von qrcode-terminal, Fehlerkorrektur M, 4 Module Ruhezone). Keine externen Referenzen. */
function qrSvg(text, label = 'QR-Code') {
  const QRCode = require('qrcode-terminal/vendor/QRCode');
  const { M } = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');
  const qr = new QRCode(-1, M); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 4, size = n + 2 * q;
  let d = '';
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (!qr.modules[y][x]) { x++; continue; }
      let w = 0; while (x + w < n && qr.modules[y][x + w]) w++;
      d += `M${x + q} ${y + q}h${w}v1h-${w}z`; x += w;
    }
  }
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

module.exports = { ENROLL, sha256hex, newEnrollToken, enrollTokenValid, otpauthUri, qrSvg, base32Encode, base32Decode, hotp, totpAt, verifyTotp, safeEqualStr, newRecoveryCode, normalizeRecovery, hashRecovery, makeRecoverySet, matchRecovery, signCookie, parseCookie, readCookieHeader, safeNext, RateLimiter, LIMITS, Store, PERIOD };
