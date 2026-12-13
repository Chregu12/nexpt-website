'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const L = require('./lib');

const COOKIE = 'nexpt_2fa';
const SESSION_SECONDS = 12 * 3600;
const MIN_FAIL_MS = 400; // Fehlerantworten brauchen immer mindestens so lang
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loginPage(next, msg, enrolled) {
  const note = !enrolled
    ? 'Die Zwei-Faktor-Anmeldung ist noch nicht eingerichtet. Richte sie auf dem Server per Kommandozeile ein (siehe auth/README.md).'
    : msg;
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Zwei-Faktor-Anmeldung · nexpt.</title>
<style>
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fbfcfa;color:#1f2622;font:16px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(92vw,380px);padding:32px;background:#fff;border:1px solid #dfe4dc;border-radius:14px}
.brand{font-size:2rem;font-weight:790;letter-spacing:-.07em;margin:0 0 4px}.brand span{color:#507a35}
p{margin:0 0 16px;color:#667069}label{display:block;font-weight:600;margin-bottom:6px;color:#1f2622}
input{width:100%;font:inherit;font-size:1.3rem;letter-spacing:.2em;text-align:center;padding:10px;border:1px solid #c9d1c6;border-radius:8px}
input:focus,button:focus-visible{outline:3px solid #3978b1;outline-offset:1px}
button{width:100%;margin-top:14px;font:inherit;font-weight:600;padding:11px;border:0;border-radius:999px;background:#507a35;color:#fff;cursor:pointer}
button:hover{background:#2f4a1f}.msg{padding:10px 12px;border-radius:8px;background:#fbeceb;color:#8a1c15;margin-bottom:16px}
small{display:block;margin-top:14px;color:#667069}
</style></head><body><main>
<h1 class="brand">nexpt<span>.</span></h1><p>Zwei-Faktor-Anmeldung für das Admin</p>
${note ? `<div class="msg" role="alert">${esc(note)}</div>` : ''}
<form method="post" action="/auth/login" autocomplete="off">
<input type="hidden" name="next" value="${esc(next)}">
<label for="code">Code aus der Authenticator-App</label>
<input id="code" name="code" inputmode="text" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" maxlength="16" required autofocus>
<button type="submit">Anmelden</button>
<small>Kein Zugriff auf die App? Gib stattdessen einen Wiederherstellungscode ein (xxxxx-xxxxx).</small>
</form></main></body></html>`;
}

const ENROLL_JS = `'use strict';
(function () {
  function fallback(text) {
    var t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
    document.body.appendChild(t); t.select();
    var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(t); return ok;
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest ? ev.target.closest('button[data-copy-from]') : null;
    if (!b) return;
    var el = document.getElementById(b.getAttribute('data-copy-from'));
    if (!el) return;
    var text = el.hasAttribute('data-copy') ? el.getAttribute('data-copy') : el.textContent;
    var label = b.getAttribute('data-label') || b.textContent;
    b.setAttribute('data-label', label);
    function done(ok) { b.textContent = ok ? 'Kopiert' : 'Markiere den Text und kopiere ihn von Hand'; setTimeout(function () { b.textContent = label; }, 2500); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallback(text)); });
    else done(fallback(text));
  });
})();
`;

const PAGE_CSS = `
:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fbfcfa;color:#1f2622;font:16px/1.5 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{width:min(94vw,560px);margin:24px 0;padding:32px;background:#fff;border:1px solid #dfe4dc;border-radius:14px}
.brand{font-size:2rem;font-weight:790;letter-spacing:-.07em;margin:0 0 4px}.brand span{color:#507a35}
h2{font-size:1.05rem;margin:26px 0 8px}p{margin:0 0 14px;color:#667069}label{display:block;font-weight:600;margin-bottom:6px;color:#1f2622}
.qr{width:220px;height:220px;margin:8px auto;border:1px solid #dfe4dc;border-radius:8px;overflow:hidden}.qr svg{display:block;width:100%;height:100%}
.val{display:block;padding:10px 12px;background:#f3f6f1;border:1px solid #dfe4dc;border-radius:8px;font:.95rem/1.5 ui-monospace,Menlo,monospace;word-break:break-all;user-select:all;color:#1f2622}
.codes{columns:2;list-style:none;margin:0 0 10px;padding:12px 16px;background:#f3f6f1;border:1px solid #dfe4dc;border-radius:8px;font:1rem/1.9 ui-monospace,Menlo,monospace;user-select:all}
a{color:#2f6a9e;word-break:break-all}ol,ul.tips{margin:0 0 14px;padding-left:20px;color:#667069}
input[name=code]{width:100%;font:inherit;font-size:1.3rem;letter-spacing:.2em;text-align:center;padding:10px;border:1px solid #c9d1c6;border-radius:8px}
input:focus,button:focus-visible,a:focus-visible{outline:3px solid #3978b1;outline-offset:1px}
button{font:inherit;font-weight:600;padding:8px 16px;margin-top:8px;border:1px solid #c9d1c6;border-radius:999px;background:#fff;color:#1f2622;cursor:pointer}
button.primary{width:100%;padding:11px;border:0;background:#507a35;color:#fff}button.primary:hover{background:#2f4a1f}
.msg{padding:10px 12px;border-radius:8px;background:#fbeceb;color:#8a1c15;margin:16px 0}.warn{padding:10px 12px;border-radius:8px;background:#fff7e0;color:#6b4e00;margin:0 0 14px}
`;

function pageShell(title, inner) {
  return `<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${esc(title)} · nexpt.</title><style>${PAGE_CSS}</style></head><body><main>
<h1 class="brand">nexpt<span>.</span></h1>${inner}</main><script src="/auth/enroll.js"></script></body></html>`;
}

function enrollPage(token, secret, account, msg) {
  const uri = L.otpauthUri(secret, account);
  const grouped = secret.match(/.{1,4}/g).join(' ');
  return pageShell('Zwei-Faktor einrichten', `<p>Zwei-Faktor-Anmeldung einrichten</p>
<div class="warn">Dieser Link und diese Seite enthalten den Schlüssel. Teile sie nicht und mache keinen Screenshot.</div>
<h2>1. QR-Code scannen</h2>
<div class="qr">${L.qrSvg(uri, 'QR-Code für die Authenticator-App')}</div>
<h2>2. Oder Link oder Schlüssel kopieren</h2>
<p>Passwortmanager erkennen den Link oder nehmen den Schlüssel im Feld «Authenticator-Schlüssel (TOTP)».</p>
<label for="otp-link">Link (otpauth)</label>
<code class="val" id="otp-link" data-copy="${esc(uri)}"><a href="${esc(uri)}" rel="noreferrer">${esc(uri)}</a></code>
<button type="button" data-copy-from="otp-link">Link kopieren</button>
<label for="otp-key" style="margin-top:14px">Schlüssel (Base32)</label>
<code class="val" id="otp-key" data-copy="${esc(secret)}">${esc(grouped)}</code>
<button type="button" data-copy-from="otp-key">Schlüssel kopieren</button>
<h2>So geht es</h2>
<ul class="tips">
<li>Bitwarden: Eintrag öffnen, bei «Authenticator-Schlüssel (TOTP)» den Schlüssel oder den Link einfügen, speichern.</li>
<li>1Password: Eintrag bearbeiten, «Einmalpasswort hinzufügen», QR scannen oder den Link einfügen.</li>
<li>Authenticator-App (zum Beispiel Aegis, Google Authenticator): QR scannen oder den Schlüssel von Hand eingeben, Zeitbasiert, 6 Stellen.</li>
</ul>
<h2>3. Code bestätigen</h2>
${msg ? `<div class="msg" role="alert">${esc(msg)}</div>` : ''}
<form method="post" action="/auth/enroll" autocomplete="off">
<input type="hidden" name="t" value="${esc(token)}">
<label for="code">Aktueller 6-stelliger Code</label>
<input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
<button class="primary" type="submit">Einrichtung abschliessen</button>
</form>`);
}

function enrollDonePage(codes) {
  return pageShell('2FA aktiv', `<p>Die Zwei-Faktor-Anmeldung ist aktiv. Du bist angemeldet.</p>
<h2>Wiederherstellungscodes</h2>
<div class="warn"><strong>Sie werden nur jetzt angezeigt.</strong> Speichere sie im Passwortmanager. Jeder Code gilt einmal.</div>
<ul class="codes" id="rc" data-copy="${esc(codes.join('\n'))}">${codes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
<button type="button" data-copy-from="rc">Codes kopieren</button>
<p style="margin-top:18px"><a href="/admin-center/">Weiter zum Admin</a></p>`);
}

function enrollGonePage() {
  return pageShell('Link ungültig', '<div class="msg" role="alert">Dieser Einrichtungslink ist nicht mehr gültig. Erzeuge auf dem Server einen neuen.</div>');
}

function createApp(opts = {}) {
  const now = opts.now || (() => Date.now());
  const store = opts.store || new L.Store(opts.dataDir || process.env.DATA_DIR || '/data');
  const trusted = new Set(opts.trustedProxies || LOOPBACK);
  const log = opts.log || ((line) => process.stdout.write(line + '\n'));
  const cookieSecure = opts.cookieSecure !== false;
  const limits = opts.limits || L.LIMITS;
  const account = opts.account || process.env.AUTH_ACCOUNT || 'christian';

  const clientIp = (req) => {
    const peer = req.socket.remoteAddress || '';
    const xr = req.headers['x-real-ip'];
    if (trusted.has(peer) && typeof xr === 'string' && /^[0-9a-fA-F:.]{3,45}$/.test(xr)) return xr;
    return peer;
  };
  const record = (req, what, result) => log(`${new Date(now()).toISOString()} ip=${clientIp(req)} ${what} ${result}`);

  const baseHeaders = (csp) => ({
    'Content-Security-Policy': csp,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  });
  const CSP_JSON = "default-src 'none'; frame-ancestors 'none'";
  const CSP_ENROLL = "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
  const CSP_PAGE = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

  function send(res, status, body, extra = {}, page = false) {
    const isStr = typeof body === 'string';
    const headers = { ...baseHeaders(page === 'enroll' ? CSP_ENROLL : page ? CSP_PAGE : CSP_JSON), ...extra };
    if (body !== undefined) headers['Content-Type'] = headers['Content-Type'] || (isStr ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8');
    res.writeHead(status, headers);
    res.end(body === undefined ? undefined : isStr ? body : JSON.stringify(body));
  }

  function session(req) {
    store.reload();
    const raw = L.readCookieHeader(req.headers.cookie, COOKIE);
    if (!raw || !store.state.secret) return null;
    return L.parseCookie(store.key, raw, now(), store.state.generation);
  }

  function setCookie(value, maxAge) {
    return `${COOKIE}=${value}; HttpOnly;${cookieSecure ? ' Secure;' : ''} SameSite=Strict; Path=/; Max-Age=${maxAge}`;
  }

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const chunks = []; let size = 0;
      let over = false;
      req.on('data', (c) => {
        size += c.length;
        if (over) return;
        if (size > 2048) { over = true; chunks.length = 0; reject(Object.assign(new Error('zu gross'), { status: 413 })); return; }
        chunks.push(c);
      });
      req.on('end', () => over || resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  async function parseBody(req, allowForm) {
    const ct = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const ok = ct === 'application/json' || (allowForm && ct === 'application/x-www-form-urlencoded');
    if (!ok) throw Object.assign(new Error('Content-Type'), { status: 415 });
    const text = await readBody(req);
    try {
      if (ct === 'application/json') { const o = JSON.parse(text); return o && typeof o === 'object' ? o : {}; }
      return Object.fromEntries(new URLSearchParams(text));
    } catch { throw Object.assign(new Error('Body'), { status: 400 }); }
  }

  /** Wie checkCode, aber für die Einrichtung: eigener Zähler, Code wird gegen das Entwurf-Secret geprüft. */
  async function checkEnrollCode(req, code) {
    const t0 = Date.now();
    const ip = clientIp(req);
    const rl = new L.RateLimiter(store.state.enrollLimits, limits);
    const wait = rl.blockedFor(ip, now());
    if (wait > 0) { record(req, 'enroll', 'gesperrt'); return { blocked: wait }; }
    const st = store.state;
    const c = typeof code === 'string' ? code.trim() : '';
    const step = st.pendingEnrollment ? L.verifyTotp(L.base32Decode(st.pendingEnrollment.secret), c, now(), -1) : null;
    if (step !== null) return { ok: true, step };
    rl.fail(ip, now());
    st.enrollToken.attempts = (st.enrollToken.attempts || 0) + 1;
    if (st.enrollToken.attempts >= L.ENROLL.maxAttempts) { st.enrollToken = null; st.pendingEnrollment = null; }
    store.save();
    record(req, 'enroll', 'fehler');
    const left = MIN_FAIL_MS - (Date.now() - t0);
    if (left > 0) await sleep(left);
    return { ok: false };
  }

  /** Sperrt, prüft den Code (TOTP oder Wiederherstellung), zählt Fehlversuche. */
  async function checkCode(req, code, { allowRecovery }) {
    const t0 = Date.now();
    const ip = clientIp(req);
    const rl = new L.RateLimiter(store.state.limits, limits);
    const wait = rl.blockedFor(ip, now());
    if (wait > 0) { record(req, 'code', 'gesperrt'); return { blocked: wait }; }
    const st = store.state;
    let ok = false, kind = null;
    const c = typeof code === 'string' ? code.trim() : '';
    if (st.secret) {
      const step = L.verifyTotp(L.base32Decode(st.secret), c, now(), st.lastStep);
      const ri = allowRecovery ? await L.matchRecovery(st.recovery, c) : -1; // läuft immer, damit die Zeit gleich bleibt
      if (step !== null) { st.lastStep = step; ok = true; kind = 'totp'; }
      else if (ri >= 0) { st.recovery.splice(ri, 1); ok = true; kind = 'recovery'; }
    }
    if (ok) { st.lastLogin = new Date(now()).toISOString(); store.save(); record(req, 'code', `ok ${kind}`); return { ok: true, kind }; }
    rl.fail(ip, now());
    store.save();
    record(req, 'code', 'fehler');
    const left = MIN_FAIL_MS - (Date.now() - t0);
    if (left > 0) await sleep(left);
    return { ok: false };
  }

  function issueCookie() {
    const payload = { exp: Math.floor(now() / 1000) + SESSION_SECONDS, sid: crypto.randomBytes(12).toString('base64url'), gen: store.state.generation };
    return setCookie(L.signCookie(store.key, payload), SESSION_SECONDS);
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname, m = req.method;

    if (p === '/auth/verify' && (m === 'GET' || m === 'HEAD')) return send(res, session(req) ? 204 : 401);

    if (p === '/auth/login' && m === 'GET') {
      // next ist der Rest der Query ab "next=" (nginx hängt $request_uri unkodiert an)
      const mm = /(?:^|&)next=(.*)$/.exec(url.search.slice(1));
      let raw = mm ? mm[1] : '';
      try { raw = decodeURIComponent(raw); } catch { raw = ''; }
      store.reload();
      return send(res, 200, loginPage(L.safeNext(raw), '', !!store.state.secret), {}, true);
    }

    if (p === '/auth/login' && m === 'POST') {
      const body = await parseBody(req, true);
      const next = L.safeNext(body.next);
      store.reload();
      const r = await checkCode(req, body.code, { allowRecovery: true });
      if (r.blocked) return send(res, 429, loginPage(next, 'Zu viele Versuche. Versuche es später erneut.', true), { 'Retry-After': String(r.blocked) }, true);
      if (!r.ok) return send(res, 401, loginPage(next, 'Der Code ist nicht gültig.', !!store.state.secret), {}, true);
      return send(res, 303, undefined, { Location: next, 'Set-Cookie': issueCookie() });
    }

    if (p === '/auth/enroll.js' && m === 'GET') {
      return send(res, 200, ENROLL_JS, { 'Content-Type': 'text/javascript; charset=utf-8' });
    }

    if (p === '/auth/enroll' && m === 'GET') {
      store.reload();
      const t = url.searchParams.get('t');
      if (!L.enrollTokenValid(store.state, t, now())) return send(res, 404, { error: 'not_found' });
      const st = store.state;
      if (!st.pendingEnrollment || st.pendingEnrollment.expiresAt !== st.enrollToken.expiresAt) {
        // Entwurf einmal pro Token erzeugen, damit ein Neuladen den gescannten Schlüssel nicht ändert
        st.pendingEnrollment = { secret: L.base32Encode(crypto.randomBytes(20)), expiresAt: st.enrollToken.expiresAt };
        store.save();
      }
      record(req, 'enroll', 'seite');
      return send(res, 200, enrollPage(t, st.pendingEnrollment.secret, account, ''), {}, 'enroll');
    }

    if (p === '/auth/enroll' && m === 'POST') {
      const body = await parseBody(req, true);
      store.reload();
      if (!L.enrollTokenValid(store.state, body.t, now()) || !store.state.pendingEnrollment) return send(res, 404, { error: 'not_found' });
      const r = await checkEnrollCode(req, body.code);
      if (r.blocked) return send(res, 429, enrollPage(body.t, store.state.pendingEnrollment.secret, account, 'Zu viele Versuche. Versuche es später erneut.'), { 'Retry-After': String(r.blocked) }, 'enroll');
      const st = store.state;
      if (!r.ok) {
        if (!st.enrollToken) return send(res, 410, enrollGonePage(), {}, 'enroll');
        return send(res, 401, enrollPage(body.t, st.pendingEnrollment.secret, account, 'Der Code stimmt nicht. Prüfe, ob der Schlüssel in der App eingetragen ist.'), {}, 'enroll');
      }
      const set = L.makeRecoverySet(10);
      Object.assign(st, { secret: st.pendingEnrollment.secret, enrolledAt: new Date(now()).toISOString(), lastStep: r.step, generation: (st.generation || 0) + 1, recovery: set.hashed, lastLogin: new Date(now()).toISOString(), enrollToken: null, pendingEnrollment: null });
      store.save();
      record(req, 'enroll', 'abgeschlossen');
      return send(res, 200, enrollDonePage(set.codes), { 'Set-Cookie': issueCookie() }, 'enroll');
    }

    if (p === '/auth/logout' && m === 'POST') {
      record(req, 'logout', 'ok');
      return send(res, 204, undefined, { 'Set-Cookie': setCookie('', 0) });
    }

    if (p === '/auth/api/status' && m === 'GET') {
      const s = session(req);
      if (!s) return send(res, 401, { error: 'unauthorized' });
      const st = store.state;
      return send(res, 200, { enrolled: !!st.secret, sessionExpiresAt: new Date(s.exp * 1000).toISOString(), recoveryCodesLeft: st.recovery.length, lastLogin: st.lastLogin });
    }

    if (p === '/auth/api/recovery' && m === 'POST') {
      if (!session(req)) return send(res, 401, { error: 'unauthorized' });
      const body = await parseBody(req, false);
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      if (!/^\d{6}$/.test(code)) { await sleep(MIN_FAIL_MS); return send(res, 401, { error: 'invalid' }); }
      const r = await checkCode(req, code, { allowRecovery: false });
      if (r.blocked) return send(res, 429, { error: 'rate_limited' }, { 'Retry-After': String(r.blocked) });
      if (!r.ok) return send(res, 401, { error: 'invalid' });
      const set = L.makeRecoverySet(10);
      store.state.recovery = set.hashed;
      store.save();
      record(req, 'recovery', 'neu erzeugt');
      return send(res, 200, { codes: set.codes });
    }

    if (p.startsWith('/auth/')) return send(res, m === 'GET' || m === 'POST' ? 404 : 405, { error: 'not_found' });
    return send(res, 404, { error: 'not_found' });
  }

  return http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      const status = e && e.status ? e.status : 500;
      if (status === 500) log(`${new Date(now()).toISOString()} Fehler ${e && e.message}`);
      if (!res.headersSent) send(res, status, { error: status === 500 ? 'internal' : 'bad_request' });
    });
  });
}

module.exports = { createApp, COOKIE, SESSION_SECONDS };

if (require.main === module) {
  const port = Number(process.env.PORT || 2371);
  const host = process.env.HOST || '127.0.0.1';
  const srv = createApp({ cookieSecure: process.env.COOKIE_SECURE !== '0' });
  srv.headersTimeout = 10000; srv.requestTimeout = 10000;
  srv.listen(port, host, () => console.log(`nexpt-auth lauscht auf ${host}:${port}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => srv.close(() => process.exit(0)));
}
