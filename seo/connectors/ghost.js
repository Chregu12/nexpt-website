// Ghost-Connector über die Admin-API (Custom-Integration, JWT HS256).
// Umgebung: GHOST_URL (z. B. http://127.0.0.1:2368), GHOST_ADMIN_KEY ("id:secret"),
// optional GHOST_HOST (Host-Header, Standard nexpt.ch).
import http from 'node:http';
import https from 'node:https';
import { signGhostJwt } from '../lib/jwt.js';
import { normalizeMediaUrl, srcsetUrls } from '../lib/mediaurl.js';
import { parseLexical, lexicalUsesImage, updateLexicalImages } from '../lib/lexical.js';

const SEO_MAP = {
  metaTitle: 'meta_title',
  metaDescription: 'meta_description',
  canonical: 'canonical_url',
  ogTitle: 'og_title',
  ogDescription: 'og_description',
  ogImage: 'og_image',
  twitterTitle: 'twitter_title',
  twitterDescription: 'twitter_description',
  twitterImage: 'twitter_image',
};
const IMAGE_FIELDS = ['feature_image', 'og_image', 'twitter_image'];

export class GhostError extends Error {
  constructor(message, status, type) {
    super(message);
    this.status = status;
    this.type = type;
  }
}

export function parseKey(key) {
  const m = /^ghost:(post|page):([A-Za-z0-9_-]+)$/.exec(String(key || ''));
  if (!m) throw new Error('Kein Ghost-Schlüssel.');
  return { kind: m[1], id: m[2] };
}

const collection = (kind) => (kind === 'post' ? 'posts' : 'pages');
const itemUrl = (kind, slug) => (kind === 'post' ? `/blog/${slug}/` : `/${slug}/`);

function htmlImageUrls(html) {
  const out = [];
  if (typeof html !== 'string') return out;
  const re = /<(?:img|source)\b[^>]*>/gi;
  for (const tag of html.match(re) || []) {
    for (const m of tag.matchAll(/\b(?:src|srcset|data-src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const v = m[1] ?? m[2];
      out.push(...(/srcset/i.test(m[0]) ? srcsetUrls(v) : [v]));
    }
  }
  return out;
}

function seoOf(item) {
  const s = { focusKeyphrase: '', noindex: false };
  for (const [k, g] of Object.entries(SEO_MAP)) s[k] = item[g] ?? '';
  return s;
}

export class GhostClient {
  constructor({ url, adminKey, host = 'nexpt.ch', timeoutMs = 20000 }) {
    this.base = String(url || '').replace(/\/+$/, '') + '/ghost/api/admin';
    this.adminKey = adminKey;
    this.host = host;
    this.timeoutMs = timeoutMs;
  }

  // node:http statt fetch: fetch (undici) verwirft den Host-Header, Ghost braucht aber nexpt.ch.
  async request(method, pathname, body) {
    const url = new URL(this.base + pathname);
    const lib = url.protocol === 'https:' ? https : http;
    const payload = body ? JSON.stringify(body) : null;
    const res = await new Promise((resolve, reject) => {
      const req = lib.request(
        url,
        {
          method,
          timeout: this.timeoutMs,
          headers: {
            Authorization: `Ghost ${signGhostJwt(this.adminKey)}`,
            'Accept-Version': 'v6.0',
            Accept: 'application/json',
            Host: this.host,
            // Ghost kennt die Adresse https://nexpt.ch und leitet HTTP sonst um. nginx setzt denselben Header.
            'X-Forwarded-Proto': 'https',
            'X-Forwarded-Host': this.host,
            ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          },
        },
        (r) => {
          const chunks = [];
          r.on('data', (c) => chunks.push(c));
          r.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            resolve({ ok: r.statusCode >= 200 && r.statusCode < 300, status: r.statusCode, text: async () => text });
          });
          r.on('error', reject);
        },
      );
      req.on('timeout', () => req.destroy(new Error('Ghost antwortet nicht (Zeitlimit).')));
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* kein JSON */
    }
    if (!res.ok) {
      const err = json?.errors?.[0];
      throw new GhostError(err?.message || err?.context || `Ghost antwortete mit ${res.status}`, res.status, err?.type);
    }
    return json;
  }

  async listAll(kind, query = '') {
    const out = [];
    for (let page = 1; page < 200; page++) {
      const j = await this.request('GET', `/${collection(kind)}/?limit=50&page=${page}${query ? '&' + query : ''}`);
      out.push(...(j[collection(kind)] || []));
      const pages = j.meta?.pagination?.pages ?? 1;
      if (page >= pages) break;
    }
    return out;
  }

  async get(kind, id, formats = '') {
    const j = await this.request('GET', `/${collection(kind)}/${encodeURIComponent(id)}/${formats ? `?formats=${formats}` : ''}`);
    return j[collection(kind)][0];
  }

  async put(kind, id, fields) {
    const j = await this.request('PUT', `/${collection(kind)}/${encodeURIComponent(id)}/`, {
      [collection(kind)]: [fields],
    });
    return j[collection(kind)][0];
  }
}

// Lädt den aktuellen Stand, berechnet mit build(current) die Änderungen und schreibt nur,
// wenn es welche gibt. Bei Versionskollision (409) einmal neu laden und wiederholen.
async function updateWithRetry(client, kind, id, formats, build) {
  for (let attempt = 0; ; attempt++) {
    const current = await client.get(kind, id, formats);
    const { fields, note } = build(current);
    if (!fields || !Object.keys(fields).length) return { changed: 0, note, current };
    try {
      await client.put(kind, id, { ...fields, updated_at: current.updated_at });
      return { changed: Object.keys(fields).length, note, current };
    } catch (e) {
      if (e instanceof GhostError && (e.status === 409 || e.type === 'UpdateCollisionError') && attempt === 0) continue;
      throw e;
    }
  }
}

const ghost = {
  id: 'ghost',
  title: 'Ghost-Blog',
  capabilities: ['media', 'pages'],
  client: null,
  ctx: null,

  async init(ctx) {
    this.ctx = ctx;
    const c = ctx?.config || {};
    const url = c.ghostUrl || c.GHOST_URL || process.env.GHOST_URL;
    const adminKey = c.ghostAdminKey || c.GHOST_ADMIN_KEY || process.env.GHOST_ADMIN_KEY;
    if (!url || !adminKey) {
      this.client = null;
      this.initError = 'GHOST_URL oder GHOST_ADMIN_KEY fehlt.';
      return;
    }
    this.initError = null;
    this.client = new GhostClient({ url, adminKey, host: c.ghostHost || process.env.GHOST_HOST || 'nexpt.ch' });
  },

  _c() {
    if (!this.client) throw new Error(this.initError || 'Ghost ist nicht konfiguriert.');
    return this.client;
  },

  async ready() {
    try {
      await this._c().request('GET', '/posts/?limit=1&fields=id');
      return true;
    } catch (e) {
      this.lastError = e.message;
      return false;
    }
  },

  async listPages() {
    const c = this._c();
    const items = [];
    for (const kind of ['post', 'page']) {
      for (const p of await c.listAll(kind)) {
        items.push({
          key: `ghost:${kind}:${p.id}`,
          kind: kind === 'post' ? 'ghost-post' : 'ghost-page',
          url: itemUrl(kind, p.slug),
          title: p.title,
          status: p.status,
          seo: seoOf(p),
        });
      }
    }
    return items;
  },

  async getPage(key) {
    const { kind, id } = parseKey(key);
    const p = await this._c().get(kind, id, 'html');
    return { title: p.title, status: p.status, url: itemUrl(kind, p.slug), html: p.html || '', seo: seoOf(p) };
  },

  async applyPageSeo(key, seo = {}) {
    let kind, id;
    try {
      ({ kind, id } = parseKey(key));
    } catch (e) {
      return [{ label: key, url: '', changed: 0, error: e.message }];
    }
    try {
      const r = await updateWithRetry(this._c(), kind, id, '', (cur) => {
        const fields = {};
        for (const [k, g] of Object.entries(SEO_MAP)) {
          if (seo[k] === undefined) continue;
          const v = typeof seo[k] === 'string' && seo[k].trim() ? seo[k].trim() : null;
          if ((cur[g] ?? null) !== v) fields[g] = v;
        }
        return { fields };
      });
      const t = { label: r.current.title, url: itemUrl(kind, r.current.slug), changed: r.changed };
      if (seo.noindex === true) t.note = 'noindex wird in Ghost nicht gesetzt.';
      return [t];
    } catch (e) {
      return [{ label: key, url: '', changed: 0, error: e.message }];
    }
  },

  async _usages(url) {
    const want = normalizeMediaUrl(url);
    if (!want) return [];
    const c = this._c();
    const out = [];
    for (const kind of ['post', 'page']) {
      for (const p of await c.listAll(kind, 'formats=html,lexical')) {
        const inFields = IMAGE_FIELDS.some((f) => p[f] && normalizeMediaUrl(p[f]) === want);
        const inHtml = htmlImageUrls(p.html).some((u) => normalizeMediaUrl(u) === want);
        const lex = parseLexical(p.lexical);
        const inLexical = lex ? lexicalUsesImage(lex, want) : false;
        if (inFields || inHtml || inLexical) out.push({ kind, post: p });
      }
    }
    return out;
  },

  async findMediaUsage(url) {
    return (await this._usages(url)).map(({ kind, post }) => ({
      label: post.title,
      url: itemUrl(kind, post.slug),
      ref: `ghost:${kind}:${post.id}`,
    }));
  },

  async applyMedia(meta) {
    const want = normalizeMediaUrl(meta?.url);
    const targets = [];
    let usages;
    try {
      usages = await this._usages(want);
    } catch (e) {
      return [{ label: 'Ghost', url: '', changed: 0, error: e.message }];
    }
    for (const { kind, post } of usages) {
      const label = post.title;
      const url = itemUrl(kind, post.slug);
      try {
        const r = await updateWithRetry(this._c(), kind, post.id, 'html,lexical', (cur) => {
          const fields = {};
          let note;
          if (meta.alt && cur.feature_image && normalizeMediaUrl(cur.feature_image) === want && (cur.feature_image_alt ?? '') !== meta.alt) {
            fields.feature_image_alt = meta.alt;
          }
          if (parseLexical(cur.lexical)) {
            const u = updateLexicalImages(cur.lexical, want, meta);
            if (u.changed) fields.lexical = u.lexical;
          } else if (htmlImageUrls(cur.html).some((x) => normalizeMediaUrl(x) === want)) {
            note = 'Beitrag hat nur mobiledoc, Bild im Text übersprungen.';
          }
          return { fields, note };
        });
        const t = { label, url, changed: r.changed };
        if (r.note) t.note = r.note;
        targets.push(t);
      } catch (e) {
        targets.push({ label, url, changed: 0, error: e.message });
      }
    }
    return targets;
  },
};

export default ghost;
