'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const L = require('../lib');
const { createApp } = require('../server');

const RFC = Buffer.from('12345678901234567890');
// RFC 6238 Anhang B (SHA1, 8 Stellen); für 6 Stellen die letzten 6
const VEC = [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']];

test('TOTP: RFC-6238-Testvektoren', () => {
  for (const [t, ref] of VEC) {
    assert.equal(L.totpAt(RFC, t, 8), ref);
    assert.equal(L.totpAt(RFC, t, 6), ref.slice(-6));
  }
});
test('Base32 Rundlauf', () => {
  const b = Buffer.from('Hallo Welt 123456'); assert.deepEqual(L.base32Decode(L.base32Encode(b)), b);
  assert.equal(L.base32Encode(RFC), 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
});
test('Fenster ±1 und Replay', () => {
  const now = 1111111109 * 1000; const cur = Math.floor(now / 30000);
  const at = (s) => L.hotp(RFC, s);
  assert.equal(L.verifyTotp(RFC, at(cur), now), cur);
  assert.equal(L.verifyTotp(RFC, at(cur - 1), now), cur - 1);
  assert.equal(L.verifyTotp(RFC, at(cur + 1), now), cur + 1);
  assert.equal(L.verifyTotp(RFC, at(cur - 2), now), null);
  assert.equal(L.verifyTotp(RFC, at(cur + 2), now), null);
  assert.equal(L.verifyTotp(RFC, at(cur), now, cur), null, 'gleicher Schritt');
  assert.equal(L.verifyTotp(RFC, at(cur - 1), now, cur), null, 'älterer Schritt');
  assert.equal(L.verifyTotp(RFC, 'abc123', now), null);
  assert.equal(L.verifyTotp(RFC, '12345', now), null);
});
test('Rate-Limit: 5 je IP, 20 global', () => {
  const rl = new L.RateLimiter({}); const t = 1e9;
  for (let i = 0; i < 4; i++) rl.fail('1.1.1.1', t + i);
  assert.equal(rl.blockedFor('1.1.1.1', t + 10), 0);
  rl.fail('1.1.1.1', t + 5);
  assert.ok(rl.blockedFor('1.1.1.1', t + 10) > 0);
  assert.equal(rl.blockedFor('2.2.2.2', t + 10), 0);
  assert.equal(rl.blockedFor('1.1.1.1', t + 15 * 60e3 + 10), 0, 'nach 15 Minuten frei');
  const g = new L.RateLimiter({});
  for (let i = 0; i < 20; i++) g.fail('10.0.0.' + i, t + i);
  assert.ok(g.blockedFor('9.9.9.9', t + 100) > 0, 'global gesperrt');
  assert.equal(g.blockedFor('9.9.9.9', t + 3600e3 + 100), 0);
});
test('Cookie: Signatur, Ablauf, Generation', () => {
  const key = Buffer.alloc(32, 7); const now = 1e12;
  const good = L.signCookie(key, { exp: now / 1000 + 100, sid: 'a', gen: 3 });
  assert.ok(L.parseCookie(key, good, now, 3));
  assert.equal(L.parseCookie(key, good, now, 4), null, 'Generation widerrufen');
  assert.equal(L.parseCookie(key, good, now + 200e3, 3), null, 'abgelaufen');
  const [body, mac] = good.split('.');
  assert.equal(L.parseCookie(key, body + '.' + mac.slice(0, -2) + 'AA', now, 3), null, 'Signatur verändert');
  const forged = Buffer.from(JSON.stringify({ exp: now / 1000 + 99999, sid: 'a', gen: 3 })).toString('base64url');
  assert.equal(L.parseCookie(key, forged + '.' + mac, now, 3), null, 'Payload verändert');
  assert.equal(L.parseCookie(Buffer.alloc(32, 8), good, now, 3), null, 'anderer Schlüssel');
  assert.equal(L.parseCookie(key, 'x', now, 3), null);
  assert.equal(L.parseCookie(key, undefined, now, 3), null);
});
test('Open-Redirect-Filter', () => {
  const d = '/admin-center/';
  assert.equal(L.safeNext('/ghost/#/posts'), '/ghost/#/posts');
  assert.equal(L.safeNext('/admin-center/#/x?a=1'), '/admin-center/#/x?a=1');
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/ghost//evil.com', '/ghost/\\evil', '/other/', '', undefined, null, 42, '/ghost/\r\nSet-Cookie:x', '/ghost/ x', 'javascript:alert(1)', '/ghost/' + 'a'.repeat(600)])
    assert.equal(L.safeNext(bad), d, String(bad));
});
test('Wiederherstellungscode: Format, einmalig', async () => {
  const set = L.makeRecoverySet(10);
  assert.equal(set.codes.length, 10);
  for (const c of set.codes) assert.match(c, /^[a-z0-9]{5}-[a-z0-9]{5}$/);
  const list = [...set.hashed];
  assert.ok(!JSON.stringify(list).includes(set.codes[0]));
  const i = await L.matchRecovery(list, set.codes[3].toUpperCase());
  assert.equal(i, 3);
  list.splice(i, 1);
  assert.equal(await L.matchRecovery(list, set.codes[3]), -1);
  assert.equal(await L.matchRecovery(list, 'nonsense'), -1);
});

// ---- Integration gegen echten HTTP-Server ----
function mkEnv(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexpt-auth-'));
  let clock = 1700000000000;
  const store = new L.Store(dir);
  const secret = L.base32Encode(RFC);
  const set = L.makeRecoverySet(10);
  Object.assign(store.state, { secret, recovery: set.hashed, generation: 1 }); store.save();
  const srv = createApp({ store, now: () => clock, log: () => {}, cookieSecure: true, ...opts });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${srv.address().port}`;
    resolve({ dir, store, srv, base, set, tick: (ms) => (clock += ms), code: (off = 0) => L.hotp(RFC, Math.floor(clock / 30000) + off),
      post: (p, body, h = {}) => fetch(base + p, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', ...h }, body }),
      close: () => { srv.closeAllConnections(); srv.close(); } });
  }));
}
const cookieOf = (r) => (r.headers.get('set-cookie') || '').split(';')[0];

test('state.json und cookie.key haben Rechte 0600', async () => {
  const e = await mkEnv();
  assert.equal(fs.statSync(path.join(e.dir, 'state.json')).mode & 0o777, 0o600);
  assert.equal(fs.statSync(path.join(e.dir, 'cookie.key')).mode & 0o777, 0o600);
  assert.equal(fs.statSync(e.dir).mode & 0o777, 0o700);
  e.close();
});
test('Login, Verify, Status, Replay, Logout, Header', async () => {
  const e = await mkEnv();
  assert.equal((await fetch(e.base + '/auth/verify')).status, 401);
  const r = await e.post('/auth/login', `code=${e.code()}&next=${encodeURIComponent('/ghost/#/posts')}`);
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/ghost/#/posts');
  const sc = r.headers.get('set-cookie');
  assert.match(sc, /nexpt_2fa=[^;]+; HttpOnly; Secure; SameSite=Strict; Path=\/; Max-Age=43200/);
  const ck = cookieOf(r);
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: ck } })).status, 204);
  const st = await (await fetch(e.base + '/auth/api/status', { headers: { cookie: ck } })).json();
  assert.equal(st.enrolled, true); assert.equal(st.recoveryCodesLeft, 10); assert.ok(st.sessionExpiresAt);
  assert.equal((await fetch(e.base + '/auth/api/status')).status, 401);
  // Replay desselben Codes
  assert.equal((await e.post('/auth/login', `code=${e.code()}`)).status, 401);
  // Header
  const page = await fetch(e.base + '/auth/login?next=/ghost/');
  assert.equal(page.headers.get('x-frame-options'), 'DENY');
  assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'.*form-action 'self'/);
  assert.match(await page.text(), /value="\/ghost\/"/);
  // Logout
  const lo = await e.post('/auth/logout', '');
  assert.equal(lo.status, 204); assert.match(lo.headers.get('set-cookie'), /Max-Age=0/);
  e.close();
});
test('Open-Redirect im Login-POST', async () => {
  const e = await mkEnv();
  const r = await e.post('/auth/login', `code=${e.code()}&next=${encodeURIComponent('//evil.com')}`);
  assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/admin-center/');
  e.close();
});
test('Wiederherstellungscode im Login ist einmalig', async () => {
  const e = await mkEnv();
  const rc = e.set.codes[0];
  assert.equal((await e.post('/auth/login', `code=${rc}`)).status, 303);
  assert.equal((await e.post('/auth/login', `code=${rc}`)).status, 401);
  assert.equal(e.store.state.recovery.length, 9);
  e.close();
});
test('Widerrufene Generation macht Cookie ungültig', async () => {
  const e = await mkEnv();
  const ck = cookieOf(await e.post('/auth/login', `code=${e.code()}`));
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: ck } })).status, 204);
  e.store.state.generation++; e.store.save();
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: ck } })).status, 401);
  e.close();
});
test('Falsche Eingaben: gleiche Antwort, Rate-Limit mit 429 und Retry-After, persistent', async () => {
  const e = await mkEnv();
  const bodies = [];
  for (const bad of ['000000', 'abcde-fghjk', 'zzz', '']) {
    const r = await e.post('/auth/login', `code=${bad}`, { 'x-real-ip': '9.9.9.9' });
    assert.equal(r.status, 401); bodies.push(await r.text());
  }
  assert.equal(new Set(bodies).size, 1, 'Antworten identisch');
  const r5 = await e.post('/auth/login', 'code=111111', { 'x-real-ip': '9.9.9.9' });
  assert.equal(r5.status, 401);
  const r6 = await e.post('/auth/login', `code=${e.code()}`, { 'x-real-ip': '9.9.9.9' });
  assert.equal(r6.status, 429);
  assert.ok(Number(r6.headers.get('retry-after')) > 0);
  // andere IP nicht betroffen
  assert.equal((await e.post('/auth/login', `code=${e.code()}`, { 'x-real-ip': '8.8.8.8' })).status, 303);
  // Persistenz: neuer Store aus der Datei kennt die Sperre
  const s2 = new L.Store(e.dir);
  assert.ok(new L.RateLimiter(s2.state.limits).blockedFor('9.9.9.9', 1700000000000) > 0);
  e.close();
});
test('X-Real-IP wird nur von vertrauenswürdigem Peer akzeptiert', async () => {
  const e = await mkEnv({ trustedProxies: ['10.99.99.99'] });
  for (let i = 0; i < 5; i++) await e.post('/auth/login', 'code=000000', { 'x-real-ip': '7.7.7.' + i });
  // Peer ist 127.0.0.1 und nicht vertrauenswürdig: alle zählen auf 127.0.0.1
  assert.equal((await e.post('/auth/login', `code=${e.code()}`, { 'x-real-ip': '7.7.7.99' })).status, 429);
  e.close();
});
test('Recovery-API: braucht Cookie und aktuellen Code; Eingabegrenzen', async () => {
  const e = await mkEnv();
  const J = { 'content-type': 'application/json' };
  assert.equal((await e.post('/auth/api/recovery', JSON.stringify({ code: e.code() }), J)).status, 401);
  const ck = cookieOf(await e.post('/auth/login', `code=${e.code()}`));
  e.tick(30000);
  assert.equal((await e.post('/auth/api/recovery', JSON.stringify({ code: '000000' }), { ...J, cookie: ck })).status, 401);
  assert.equal((await e.post('/auth/api/recovery', JSON.stringify({ code: e.set.codes[1] }), { ...J, cookie: ck })).status, 401, 'Wiederherstellungscode genügt nicht');
  const r = await e.post('/auth/api/recovery', JSON.stringify({ code: e.code() }), { ...J, cookie: ck });
  assert.equal(r.status, 200);
  const { codes } = await r.json();
  assert.equal(codes.length, 10); assert.equal(e.store.state.recovery.length, 10);
  assert.equal(await L.matchRecovery(e.store.state.recovery, e.set.codes[2]), -1, 'alte Codes ungültig');
  assert.ok((await L.matchRecovery(e.store.state.recovery, codes[0])) >= 0);
  // Content-Type und Grösse
  assert.equal((await e.post('/auth/api/recovery', 'code=1', { cookie: ck })).status, 415);
  assert.equal((await e.post('/auth/login', 'code=' + 'a'.repeat(5000))).status, 413);
  e.close();
});
test('Nicht eingerichtet: Login scheitert, verify 401', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexpt-auth-'));
  const srv = createApp({ dataDir: dir, log: () => {} });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  assert.equal((await fetch(base + '/auth/verify')).status, 401);
  const r = await fetch(base + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=123456', redirect: 'manual' });
  assert.equal(r.status, 401);
  srv.closeAllConnections(); srv.close();
});
