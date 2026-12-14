// HTTP-Anwendung: Routing, Validierung, Fehlerformat. Unabhängig vom Listener, damit sie testbar bleibt.
import { SEO_FIELDS, emptySeo, normalizeSeo } from './store.js';
import { normalizeMediaUrl, cleanMediaMeta, stripTags } from './media.js';
import { SITE_PAGES, siteByKey, validKey, kindOfKey } from './sitepages.js';
import { buildOverrides, writeOverrides } from './overrides.js';
import { analyze } from './analyze/index.js';
import { extractDocument } from './html.js';

export const BODY_LIMIT = 256 * 1024;
const LOCAL = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

export class HttpError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}
const bad = (msg, code = 'bad_request') => new HttpError(400, code, msg);

const SEO_LIMITS = {
  focusKeyphrase: 100, metaTitle: 200, metaDescription: 500, canonical: 500,
  ogTitle: 200, ogDescription: 500, ogImage: 500, twitterTitle: 200, twitterDescription: 500, twitterImage: 500,
};

export function cleanSeo(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw bad('seo muss ein Objekt sein');
  const out = emptySeo();
  for (const f of SEO_FIELDS) {
    const v = input[f];
    if (v === undefined || v === null) continue;
    if (f === 'noindex') {
      if (typeof v !== 'boolean') throw bad('noindex muss true oder false sein');
      out.noindex = v;
      continue;
    }
    if (typeof v !== 'string') throw bad(`${f} muss Text sein`);
    const c = stripTags(v);
    if ([...c].length > SEO_LIMITS[f]) throw bad(`${f} ist zu lang (höchstens ${SEO_LIMITS[f]} Zeichen)`);
    if ((f === 'canonical' || f === 'ogImage' || f === 'twitterImage') && c && !/^(https?:\/\/[^\s]+|\/[^\s]*)$/.test(c)) throw bad(`${f} muss eine Adresse sein (https://… oder /pfad)`);
    out[f] = c;
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > BODY_LIMIT) { req.resume(); return reject(new HttpError(413, 'too_large', 'Anfrage ist zu gross (höchstens 256 KB)')); }
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (c) => {
      if (done) return;
      size += c.length;
      if (size > BODY_LIMIT) { done = true; chunks.length = 0; req.resume(); reject(new HttpError(413, 'too_large', 'Anfrage ist zu gross (höchstens 256 KB)')); return; }
      chunks.push(c);
    });
    req.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks).toString('utf8')); } });
    req.on('error', (e) => { if (!done) { done = true; reject(e); } });
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  if (!raw.trim()) return {};
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.startsWith('application/json')) throw new HttpError(415, 'unsupported_media_type', 'Content-Type muss application/json sein');
  let v;
  try { v = JSON.parse(raw); } catch { throw bad('Ungültiges JSON'); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw bad('Der Body muss ein JSON-Objekt sein');
  return v;
}

const notReady = (d) => (/^Nicht bereit/.test(d || '') ? d : `Nicht bereit: ${d || 'unbekannt'}`);

export function createApp({ config, store, registry, fetchHtml, log }) {
  function regenerate() {
    try { writeOverrides(store, config.publicDir); } catch (e) { log('error', 'overrides.json nicht geschrieben', { detail: String(e.message) }); }
  }
  store.onChange((what) => { if (what !== 'media-applied' && what !== 'page-applied') regenerate(); });
  regenerate();

  const q = (url, name) => url.searchParams.get(name);

  async function connectorsFor(cap) {
    const all = await registry.list();
    return all.filter((c) => c.capabilities.includes(cap));
  }

  async function runApplyMedia(meta) {
    const results = [];
    let clean = true;
    for (const c of await connectorsFor('media')) {
      if (!c.ready) { results.push({ connector: c.id, targets: [{ label: c.title, url: '', changed: 0, error: notReady(c.detail) }] }); clean = false; continue; }
      const r = await registry.safeCall(c.id, 'applyMedia', meta);
      if (!r.ok) { results.push({ connector: c.id, targets: [{ label: c.title, url: '', changed: 0, error: r.error }] }); clean = false; continue; }
      const targets = Array.isArray(r.value) ? r.value : [];
      if (targets.some((t) => t && t.error)) clean = false;
      results.push({ connector: c.id, targets });
    }
    return { results, clean };
  }

  async function mediaMetaOr404(urlParam) {
    const url = normalizeMediaUrl(urlParam);
    if (!url) throw bad('url fehlt oder ist ungültig');
    return url;
  }

  async function listPagesAll() {
    const items = [];
    const warnings = [];
    const mk = (base) => {
      const rec = store.getPageRecord(base.key);
      return {
        key: base.key, kind: base.kind, url: base.url || '', title: base.title || '', status: base.status || '',
        seo: store.getPageSeo(base.key),
        scores: store.getScores(base.key),
        appliedAt: rec?.appliedAt || null,
      };
    };
    for (const p of SITE_PAGES) items.push(mk({ ...p, url: p.path }));
    for (const c of await connectorsFor('pages')) {
      if (!c.ready) { warnings.push(`${c.title}: ${c.detail || 'nicht bereit'}`); continue; }
      const r = await registry.safeCall(c.id, 'listPages');
      if (!r.ok) { warnings.push(`${c.title}: ${r.error}`); continue; }
      for (const p of Array.isArray(r.value) ? r.value : []) {
        if (!p || !validKey(p.key) || p.key.startsWith('site:')) continue;
        items.push(mk({ key: p.key, kind: p.kind || kindOfKey(p.key), url: p.url, title: p.title, status: p.status }));
      }
    }
    return { items, ...(warnings.length ? { warnings } : {}) };
  }

  async function loadPage(key) {
    const id = registry.idForKey(key);
    if (!id) throw bad('Unbekannter Schlüssel');
    return registry.call(id, 'getPage', key);
  }

  const routes = {
    'GET /health': async () => ({ ok: true, version: config.version, connectors: await registry.list() }),
    'GET /connectors': async () => registry.list(),

    'GET /media': async () => ({ items: store.listMedia() }),
    'GET /media/meta': async ({ url }) => {
      const u = await mediaMetaOr404(q(url, 'url'));
      return { url: u, alt: '', title: '', caption: '', description: '', updatedAt: null, appliedAt: null, ...(store.getMedia(u) || {}) };
    },
    'PUT /media/meta': async ({ body }) => {
      const u = await mediaMetaOr404(body.url);
      const c = cleanMediaMeta(body);
      if (c.error) throw bad(c.error);
      const saved = store.setMedia(u, c.value);
      return { appliedAt: null, ...saved };
    },
    'POST /media/apply': async ({ body }) => {
      const u = await mediaMetaOr404(body.url);
      const meta = store.getMedia(u);
      if (!meta) throw new HttpError(404, 'not_found', 'Für dieses Bild sind noch keine Angaben gespeichert');
      const { results, clean } = await runApplyMedia(meta);
      if (clean && results.length) store.markMediaApplied(u);
      return { results };
    },
    'POST /media/apply-all': async () => {
      const merged = new Map();
      let n = 0;
      for (const meta of store.listMedia()) {
        if (!meta.updatedAt) continue;
        n++;
        const { results, clean } = await runApplyMedia(meta);
        for (const r of results) merged.set(r.connector, [...(merged.get(r.connector) || []), ...r.targets]);
        if (clean && results.length) store.markMediaApplied(meta.url);
      }
      return { results: [...merged].map(([connector, targets]) => ({ connector, targets })), count: n };
    },

    'GET /pages': async () => listPagesAll(),
    'GET /pages/seo': async ({ url }) => {
      const key = q(url, 'key');
      if (!validKey(key)) throw bad('key fehlt oder ist ungültig');
      const seo = store.getPageSeo(key);
      let current = { title: '', metaDescription: '', canonical: '', h1: '', wordCount: 0 };
      let note;
      try {
        const page = await loadPage(key);
        const d = extractDocument(page?.html || '');
        current = { title: d.title || page?.title || '', metaDescription: d.metaDescription, canonical: d.canonical, h1: d.h1Texts[0] || '', wordCount: d.wordCount };
      } catch (e) { note = `Aktueller Stand nicht lesbar: ${e.message}`; }
      return { key, seo, current, ...(note ? { note } : {}) };
    },
    'PUT /pages/seo': async ({ body }) => {
      if (!validKey(body.key)) throw bad('key fehlt oder ist ungültig');
      const seo = cleanSeo(body.seo);
      return { key: body.key, seo: store.setPageSeo(body.key, seo) };
    },
    'POST /pages/apply': async ({ body }) => {
      const key = body.key;
      if (!validKey(key)) throw bad('key fehlt oder ist ungültig');
      const id = registry.idForKey(key);
      const info = (await registry.list()).find((c) => c.id === id);
      let targets;
      let ok = false;
      if (!info || !info.ready) targets = [{ label: info?.title || id, url: '', changed: 0, error: notReady(info?.detail || 'Connector fehlt') }];
      else {
        const r = await registry.safeCall(id, 'applyPageSeo', key, store.getPageSeo(key));
        if (!r.ok) targets = [{ label: info.title, url: '', changed: 0, error: r.error }];
        else { targets = Array.isArray(r.value) ? r.value : []; ok = !targets.some((t) => t && t.error); }
      }
      if (ok) store.markPageApplied(key);
      return { results: [{ connector: id, targets }] };
    },

    'GET /overrides.json': async () => ({ __raw: buildOverrides(store), headers: { 'Cache-Control': 'public, max-age=60' } }),

    'POST /analyze': async ({ body }) => {
      for (const f of ['key', 'url', 'html', 'title', 'metaDescription', 'slug', 'focusKeyphrase', 'locale', 'type']) {
        if (body[f] !== undefined && body[f] !== null && typeof body[f] !== 'string') throw bad(`${f} muss Text sein`);
      }
      if (body.locale && body.locale !== 'de') throw bad('Nur locale "de" wird unterstützt');
      if (body.key && !validKey(body.key)) throw bad('key ist ungültig');
      if (!body.key && !body.url && typeof body.html !== 'string') throw bad('key, url oder html ist nötig');
      let html = typeof body.html === 'string' ? body.html : null;
      let pageUrl = body.url || '';
      let pageSeo = {};
      if (html === null) {
        if (body.key) {
          let page;
          try { page = await loadPage(body.key); } catch (e) { throw new HttpError(502, 'connector_error', `Seite konnte nicht geladen werden: ${e.message}`); }
          html = page?.html || '';
          pageUrl = pageUrl || page?.url || '';
          pageSeo = page?.seo && typeof page.seo === 'object' ? page.seo : {};
        } else {
          try { html = (await fetchHtml(body.url)).html; } catch (e) { throw new HttpError(502, 'fetch_failed', `Seite konnte nicht geladen werden: ${e.message}`); }
        }
      }
      if (!pageUrl && body.key?.startsWith('site:')) pageUrl = body.key.slice(5);
      const stored = body.key ? store.getPageSeo(body.key) : emptySeo();
      const override = {};
      for (const [k, v] of Object.entries({ ...normalizeSeo(pageSeo), ...Object.fromEntries(Object.entries(stored).filter(([, v]) => v)) })) if (v) override[k] = v;
      const kpIn = body.focusKeyphrase;
      const used = store.allKeyphrases().filter((u) => u.key !== body.key).map((u) => ({ ...u, label: siteByKey(u.key)?.title || u.key }));
      const type = body.type === 'post' || body.type === 'page' ? body.type : (body.key?.startsWith('ghost:post:') || /^\/blog\/.+/.test(pageUrl) ? 'post' : 'page');
      const result = analyze({
        html, url: pageUrl, slug: body.slug, focusKeyphrase: kpIn !== undefined ? kpIn : undefined,
        title: body.title || '', metaDescription: body.metaDescription || '', type, override, used,
      });
      if (body.key) store.setScores(body.key, { seo: result.seo.score, readability: result.readability.score });
      const { page, ...rest } = result;
      return rest;
    },
  };

  async function handle(req, res) {
    const started = Date.now();
    let status = 500;
    const send = (code, obj, headers = {}) => {
      status = code;
      const payload = Buffer.from(JSON.stringify(obj));
      res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8', 'Content-Length': payload.length,
        'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'X-Frame-Options': 'DENY',
        'Cross-Origin-Resource-Policy': 'same-origin', ...headers,
      });
      res.end(payload);
    };
    let pathname = '-';
    try {
      const remote = req.socket.remoteAddress || '';
      if (!LOCAL.has(remote)) throw new HttpError(403, 'forbidden', 'Zugriff nur von localhost');
      const url = new URL(req.url, 'http://localhost');
      pathname = url.pathname;
      let p = pathname.replace(/^\/seo-api(?=\/|$)/, '').replace(/^\/v1(?=\/|$)/, '');
      if (p.length > 1) p = p.replace(/\/+$/, '');
      if (!p) p = '/';
      const method = req.method === 'HEAD' ? 'GET' : req.method;
      const handler = routes[`${method} ${p}`];
      if (!handler) {
        const allowed = Object.keys(routes).filter((r) => r.split(' ')[1] === p).map((r) => r.split(' ')[0]);
        if (allowed.length) throw Object.assign(new HttpError(405, 'method_not_allowed', 'Methode nicht erlaubt'), { allow: allowed.join(', ') });
        throw new HttpError(404, 'not_found', 'Nicht gefunden');
      }
      const body = method === 'PUT' || method === 'POST' ? await readJson(req) : {};
      const out = await handler({ url, body, req });
      if (out && out.__raw) send(200, out.__raw, out.headers);
      else send(200, out);
    } catch (e) {
      if (e instanceof HttpError) send(e.status, { error: { code: e.code, message: e.message } }, e.allow ? { Allow: e.allow } : {});
      else {
        log('error', 'Unerwarteter Fehler', { detail: String(e && e.message), stack: String(e && e.stack).split('\n').slice(1, 3).join(' | ') });
        send(500, { error: { code: 'internal', message: 'Interner Fehler' } });
      }
    } finally {
      log('info', 'request', { method: req.method, path: pathname, status, ms: Date.now() - started });
    }
  }

  return { handle, regenerate };
}
