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
  assert.match(sc, /nexpt_2fa=[^;]+; HttpOnly; Secure; SameSite=Strict; Path=\/(?!;)/);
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

// ---- Einrichtungslink ----
const { spawnSync } = require('node:child_process');
const cli = (dir, ...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'cli.js'), ...a], { env: { ...process.env, DATA_DIR: dir, PUBLIC_URL: 'https://example.test/' }, encoding: 'utf8' });
const totpFor = (secretB32, ms) => L.hotp(L.base32Decode(secretB32), Math.floor(ms / 30000));

async function enrollEnv({ enrolled = false, ttl = 600 } = {}) {
  const e = await mkEnv();
  if (!enrolled) { Object.assign(e.store.state, { secret: null, recovery: [] }); }
  const t = L.newEnrollToken(ttl, 1700000000000);
  e.store.state.enrollToken = t.record; e.store.save();
  e.token = t.token;
  e.get = (tok = t.token) => fetch(`${e.base}/auth/enroll?t=${encodeURIComponent(tok)}`);
  e.pendingCode = (off = 0) => totpFor(e.store.state.pendingEnrollment.secret, 1700000000000 + off * 30000);
  return e;
}

test('Einrichtungslink: Token-Hash, Ablauf, kein Klartext im State', async () => {
  const e = await enrollEnv({ enrolled: true });
  assert.equal(e.token.length, 43); // 32 Byte base64url
  assert.ok(!fs.readFileSync(path.join(e.dir, 'state.json'), 'utf8').includes(e.token));
  assert.equal(L.enrollTokenValid(e.store.state, e.token, 1700000000000 + 599e3), true);
  assert.equal(L.enrollTokenValid(e.store.state, e.token, 1700000000000 + 601e3), false);
  assert.equal(L.enrollTokenValid(e.store.state, e.token + 'x', 1700000000000), false);
  assert.equal(L.enrollTokenValid(e.store.state, '', 1700000000000), false);
  assert.equal(L.enrollTokenValid(e.store.state, undefined, 1700000000000), false);
  e.close();
});
test('Einrichtungslink: kein Zugriff ohne oder mit falschem Token (404 ohne Hinweis)', async () => {
  const e = await enrollEnv();
  for (const q of ['', '?t=', '?t=falsch', `?t=${e.token}x`]) {
    const r = await fetch(`${e.base}/auth/enroll${q}`);
    assert.equal(r.status, 404); assert.equal(await r.text(), '{"error":"not_found"}');
  }
  assert.equal((await e.post('/auth/enroll', `t=falsch&code=123456`)).status, 404);
  assert.equal((await e.post('/auth/enroll', `code=123456`)).status, 404);
  e.tick(601e3);
  assert.equal((await e.get()).status, 404, 'abgelaufen');
  e.close();
});
test('Einrichtungslink: Seite, Header, CSP, SVG, otpauth-URI', async () => {
  const e = await enrollEnv();
  const r = await e.get();
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('x-frame-options'), 'DENY');
  const csp = r.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self'/); assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  const html = await r.text();
  const secret = e.store.state.pendingEnrollment.secret;
  assert.match(secret, /^[A-Z2-7]{32}$/); // 160 Bit, ohne Padding
  assert.equal(L.base32Decode(secret).length, 20);
  assert.ok(html.includes(`otpauth://totp/Nexpt:christian?secret=${secret}&amp;issuer=Nexpt&amp;period=30&amp;digits=6&amp;algorithm=SHA1`));
  assert.ok(html.includes(secret.match(/.{1,4}/g).join(' ')));
  assert.ok(html.includes(`data-copy="${secret}"`));
  assert.doesNotMatch(html, /<script(?![^>]*src=)/);
  const svg = /<svg[\s\S]*?<\/svg>/.exec(html)[0];
  assert.doesNotMatch(svg, /https?:|href|<image|<script|url\(/i);
  assert.match(html, /Authenticator-Schlüssel \(TOTP\)/);
  await e.get(); assert.equal(e.store.state.pendingEnrollment.secret, secret, 'Neuladen ändert den Entwurf nicht');
  assert.equal(L.enrollTokenValid(e.store.state, e.token, 1700000000000), true);
  assert.equal(fs.statSync(path.join(e.dir, 'state.json')).mode & 0o777, 0o600);
  const js = await fetch(e.base + '/auth/enroll.js');
  assert.equal(js.status, 200); assert.match(js.headers.get('content-type'), /javascript/); assert.equal(js.headers.get('cache-control'), 'no-store');
  e.close();
});
test('Einrichtungslink: Abschluss, Wiederherstellungscodes einmalig, Cookie, Replay, Token verbraucht', async () => {
  const e = await enrollEnv();
  await e.get();
  const secret = e.store.state.pendingEnrollment.secret;
  assert.equal(e.store.state.secret, null, 'Entwurf ist noch nicht aktiv');
  const code = e.pendingCode();
  const r = await e.post('/auth/enroll', `t=${e.token}&code=${code}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('set-cookie'), /nexpt_2fa=[^;]+; HttpOnly; Secure; SameSite=Strict/);
  const html = await r.text();
  const codes = [...html.matchAll(/<li>([a-z0-9]{5}-[a-z0-9]{5})<\/li>/g)].map((m) => m[1]);
  assert.equal(codes.length, 10);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: cookieOf(r) } })).status, 204);
  const st = e.store.state;
  assert.equal(st.secret, secret); assert.equal(st.enrollToken, null); assert.equal(st.pendingEnrollment, null);
  assert.equal(st.recovery.length, 10);
  assert.ok(!JSON.stringify(st).includes(codes[0]), 'Codes nur gehasht');
  assert.equal((await e.get()).status, 404);
  assert.equal((await e.post('/auth/enroll', `t=${e.token}&code=${code}`)).status, 404);
  assert.equal((await e.post('/auth/login', `code=${code}`)).status, 401, 'Replay');
  assert.equal((await e.post('/auth/login', `code=${codes[0]}`)).status, 303);
  assert.equal((await e.post('/auth/login', `code=${codes[0]}`)).status, 401);
  e.close();
});
test('Einrichtungslink: --force-Fall entwertet alte Sitzungen erst beim Abschluss', async () => {
  const e = await enrollEnv({ enrolled: true });
  const old = cookieOf(await e.post('/auth/login', `code=${e.code()}`));
  await e.get();
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: old } })).status, 204, 'vorher noch gültig');
  const r = await e.post('/auth/enroll', `t=${e.token}&code=${e.pendingCode()}`);
  assert.equal(r.status, 200);
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: old } })).status, 401);
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: cookieOf(r) } })).status, 204);
  e.close();
});
test('Einrichtungslink: falscher Code, 5 Versuche entwerten das Token', async () => {
  const e = await enrollEnv();
  await e.get();
  const good = e.pendingCode();
  const bad = good === '000000' ? '000001' : '000000';
  const msgs = new Set();
  for (let i = 0; i < 4; i++) {
    const r = await e.post('/auth/enroll', `t=${e.token}&code=${bad}`);
    assert.equal(r.status, 401); msgs.add((await r.text()).match(/class="msg"[^>]*>([^<]*)/)[1]);
  }
  assert.equal(msgs.size, 1); assert.match([...msgs][0], /Code stimmt nicht/);
  assert.equal(e.store.state.secret, null);
  assert.equal((await e.post('/auth/enroll', `t=${e.token}&code=${bad}`)).status, 410);
  assert.equal((await e.post('/auth/enroll', `t=${e.token}&code=${good}`)).status, 404, 'auch der richtige Code geht nicht mehr');
  assert.equal(e.store.state.secret, null);
  e.close();
});
test('Einrichtungslink: Bremse getrennt vom Login', async () => {
  const e = await enrollEnv({ enrolled: true });
  await e.get();
  const bad = e.pendingCode() === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) await e.post('/auth/login', `code=${bad}`);
  assert.equal((await e.post('/auth/login', `code=${bad}`)).status, 429);
  assert.equal((await e.post('/auth/enroll', `t=${e.token}&code=${e.pendingCode()}`)).status, 200, 'Einrichtung nicht gesperrt');
  e.close();
});
test('Einrichtungslink: eigene Bremse greift mit 429', async () => {
  const e = await enrollEnv({ ttl: 1800 });
  await e.get();
  e.store.state.enrollLimits = { ips: { '127.0.0.1': Array(5).fill(1700000000000) }, global: Array(5).fill(1700000000000) };
  const r = await e.post('/auth/enroll', `t=${e.token}&code=${e.pendingCode()}`);
  assert.equal(r.status, 429); assert.ok(r.headers.get('retry-after'));
  assert.equal(e.store.state.secret, null);
  e.close();
});
test('Einrichtungslink: CLI erzeugt Token, nur Hash im State, --force bei vorhandenem Secret, ein Token', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexpt-auth-cli-'));
  const a = cli(dir, 'enroll-link');
  assert.equal(a.status, 0, a.stderr);
  const m1 = /https:\/\/example\.test\/auth\/enroll\?t=([A-Za-z0-9_-]{43})/.exec(a.stdout);
  assert.ok(m1);
  const raw = fs.readFileSync(path.join(dir, 'state.json'), 'utf8');
  assert.ok(!raw.includes(m1[1])); assert.ok(raw.includes(L.sha256hex(m1[1])));
  assert.equal(fs.statSync(path.join(dir, 'state.json')).mode & 0o777, 0o600);
  const s1 = JSON.parse(raw).enrollToken; assert.equal(s1.expiresAt - s1.createdAt, 600e3);
  const b = cli(dir, 'enroll-link', '--ttl', '120');
  const m2 = /enroll\?t=([A-Za-z0-9_-]{43})/.exec(b.stdout);
  const s2 = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).enrollToken;
  assert.equal(s2.expiresAt - s2.createdAt, 120e3); assert.equal(s2.hash, L.sha256hex(m2[1]));
  assert.equal(L.enrollTokenValid({ enrollToken: s2 }, m1[1], Date.now()), false, 'altes Token ersetzt');
  assert.notEqual(cli(dir, 'enroll-link', '--ttl', '5000').status, 0);
  assert.notEqual(cli(dir, 'enroll-link', '--ttl', '10').status, 0);
  const st = new L.Store(dir); st.state.secret = L.base32Encode(RFC); st.save();
  const c = cli(dir, 'enroll-link');
  assert.equal(c.status, 1); assert.match(c.stderr, /--force/);
  assert.equal(cli(dir, 'enroll-link', '--force').status, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).secret, L.base32Encode(RFC), 'Secret bleibt bis Abschluss');
});

// ---------- Einrichtung und Anmeldung aus der Admin-App ----------
const jpost = (e, p, obj, h = {}) => fetch(e.base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(obj) });

test('API: Anmeldung mit Code setzt ein Sitzungs-Cookie ohne Max-Age', async () => {
  const e = await mkEnv();
  assert.equal((await jpost(e, '/auth/api/login', { code: '000000' })).status, 401);
  const r = await jpost(e, '/auth/api/login', { code: e.code() });
  assert.equal(r.status, 200);
  assert.doesNotMatch(r.headers.get('set-cookie'), /Max-Age/);
  const st = await (await fetch(e.base + '/auth/api/state', { headers: { cookie: cookieOf(r) } })).json();
  assert.deepEqual(st, { enrolled: true, authenticated: true });
  assert.deepEqual(await (await fetch(e.base + '/auth/api/state')).json(), { enrolled: true, authenticated: false });
  e.close();
});

test('API: Einrichtung ohne Ghost-Sitzung abgelehnt, mit Ghost-Sitzung komplett', async () => {
  let ghostOk = false;
  const e = await mkEnv({ ghostCheck: async () => ghostOk });
  Object.assign(e.store.state, { secret: null, recovery: [] }); e.store.save();
  assert.equal((await jpost(e, '/auth/api/enroll/start', {})).status, 401);
  ghostOk = true;
  const s = await (await jpost(e, '/auth/api/enroll/start', {})).json();
  assert.match(s.secret, /^[A-Z2-7]{32}$/); assert.match(s.uri, /^otpauth:\/\/totp\//); assert.match(s.qrSvg, /^<svg/);
  assert.equal((await jpost(e, '/auth/api/enroll/confirm', { token: s.token, code: '000000' })).status, 401);
  const ok = await jpost(e, '/auth/api/enroll/confirm', { token: s.token, code: L.hotp(L.base32Decode(s.secret), Math.floor(e.tick(0) / 30000)) });
  assert.equal(ok.status, 200);
  const j = await ok.json(); assert.equal(j.codes.length, 10);
  assert.equal((await fetch(e.base + '/auth/verify', { headers: { cookie: cookieOf(ok) } })).status, 204);
  assert.equal((await fetch(e.base + '/auth/verify')).status, 401);
  // wiederholter Abschluss mit demselben Token geht nicht
  assert.equal((await jpost(e, '/auth/api/enroll/confirm', { token: s.token, code: '123456' }, { cookie: cookieOf(ok) })).status, 410);
  e.close();
});

test('API: Wer eingerichtet ist, braucht fürs Neu-Einrichten die 2FA-Sitzung, nicht Ghost', async () => {
  const e = await mkEnv({ ghostCheck: async () => true });
  assert.equal((await jpost(e, '/auth/api/enroll/start', {})).status, 401);
  const l = await jpost(e, '/auth/api/login', { code: e.code() });
  assert.equal((await jpost(e, '/auth/api/enroll/start', {}, { cookie: cookieOf(l) })).status, 200);
  e.close();
});

test('verify: ohne Einrichtung offen, nur wenn openUntilEnrolled gesetzt ist', async () => {
  const a = await mkEnv({ openUntilEnrolled: true });
  Object.assign(a.store.state, { secret: null, recovery: [] }); a.store.save();
  assert.equal((await fetch(a.base + '/auth/verify')).status, 204);
  a.close();
  const b = await mkEnv();
  Object.assign(b.store.state, { secret: null, recovery: [] }); b.store.save();
  assert.equal((await fetch(b.base + '/auth/verify')).status, 401);
  b.close();
});
