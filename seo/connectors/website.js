// Website-Connector: patcht die ausgelieferten HTML-Dateien des aktuellen Releases.
//
// Was nginx braucht (Doku, nichts wird hier konfiguriert):
//  - Der Container mountet den Release-Ordner schreibend: /var/www/nexpt-angular/current -> /site
//    (SITE_DIR=/site). "current" ist ein Symlink, der Mount muss auf den Symlink bzw. das
//    Elternverzeichnis zeigen, damit nach einem Release der neue Stand sichtbar ist.
//  - nginx liefert die Dateien statisch aus, ein Neustart nach dem Patchen ist nicht nötig.
//    Vorkomprimierte Dateien (.gz/.br) gibt es im Release nicht; sonst müssten sie neu erzeugt werden.
//  - Die Laufzeit-Überschreibung der Website lädt /seo-public/overrides.json. Dafür braucht nginx
//    in seinem server-Block eine öffentliche Location ohne auth_request, z. B.
//      location = /seo-public/overrides.json { alias /var/lib/nexpt-seo/public/overrides.json;
//        add_header Cache-Control "no-cache"; add_header Access-Control-Allow-Origin ""; }
//    (Pfad = Host-Pfad von /data/public im Container.) Fehlt sie, ignoriert die Website das still.
//  - Backups der Originale liegen unter BACKUP_DIR (Standard /data/backup/<zeitstempel>/<pfad>).
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { patchHead, patchImages, readHead } from '../lib/htmlpatch.js';
import { normalizeMediaUrl } from '../lib/mediaurl.js';

export const SITE_PAGES = [
  '/home', '/work/hr/', '/work/outline/', '/work/integration/', '/work/funktionen/',
  '/work/einsatzbereiche/', '/work/faq/', '/work/wer-wir-sind/', '/work/kontakt/',
  '/work/arbeitsweise/', '/work/entwicklung/', '/blog/',
];

const SEO_KEYS = ['title', 'description', 'canonical', 'noindex', 'ogTitle', 'ogDescription', 'ogImage', 'twitterTitle', 'twitterDescription', 'twitterImage'];
const MAX_FILES = 3000;

const stampNow = () => new Date().toISOString().replace(/[:.]/g, '-');

function cfgOf(ctx) {
  const c = ctx?.config || {};
  return {
    siteDir: c.siteDir || c.SITE_DIR || process.env.SITE_DIR || '',
    backupDir: c.backupDir || c.BACKUP_DIR || process.env.BACKUP_DIR || '/data/backup',
    publicDir: c.publicDir || c.PUBLIC_DIR || process.env.PUBLIC_DIR || '/data/public',
    siteOrigin: c.siteOrigin || process.env.SITE_ORIGIN || 'https://nexpt.ch',
  };
}

// "site:/work/hr/" -> "/work/hr/" (normalisierte Seiten-Adresse), sonst Fehler
export function pagePathFromKey(key) {
  if (typeof key !== 'string' || !key.startsWith('site:')) throw new Error('Kein Website-Schlüssel.');
  let p = key.slice(5);
  if (!/^\/[A-Za-z0-9_\-/.]*$/.test(p) || p.split('/').includes('..') || p.includes('//')) {
    throw new Error('Ungültiger Seitenpfad.');
  }
  return p === '/home/' ? '/home' : p;
}

export function fileForPath(root, pagePath) {
  const rel = pagePath.replace(/^\/+|\/+$/g, '');
  const file = path.join(root, rel, 'index.html');
  if (path.relative(root, file).startsWith('..')) throw new Error('Pfad ausserhalb des Release-Ordners.');
  return file;
}

export async function backupAndWrite(file, html, { root, backupDir, stamp }) {
  const stat = await fs.stat(file);
  const rel = path.relative(root, file);
  const target = path.join(backupDir, stamp, rel);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(file, target, fs.constants.COPYFILE_EXCL).catch((e) => {
    if (e.code !== 'EEXIST') throw e;
  });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.nexpt-${process.pid}-${randomBytes(4).toString('hex')}.tmp`);
  try {
    await fs.writeFile(tmp, html, { mode: stat.mode & 0o7777 });
    await fs.chmod(tmp, stat.mode & 0o7777);
    await fs.chown(tmp, stat.uid, stat.gid).catch(() => {});
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
}

async function walkHtml(root) {
  const out = [];
  async function rec(dir, depth) {
    if (depth > 6 || out.length >= MAX_FILES) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await rec(p, depth + 1);
      else if (e.isFile() && e.name.endsWith('.html')) out.push(p);
    }
  }
  await rec(root, 0);
  return out;
}

const pageUrlOf = (root, file) => {
  const rel = path.relative(root, path.dirname(file)).split(path.sep).join('/');
  return '/' + (rel ? rel + '/' : '');
};

// store-Felder (metaTitle ...) auf die Patch-Felder abbilden
export function seoToFields(seo = {}) {
  return {
    title: seo.metaTitle,
    description: seo.metaDescription,
    canonical: seo.canonical,
    noindex: seo.noindex === true || seo.noindex === 1 || seo.noindex === 'true',
    ogTitle: seo.ogTitle,
    ogDescription: seo.ogDescription,
    ogImage: seo.ogImage,
    twitterTitle: seo.twitterTitle,
    twitterDescription: seo.twitterDescription,
    twitterImage: seo.twitterImage,
  };
}

// Öffentliche Zusammenfassung für die Laufzeit-Überschreibung (/data/public/overrides.json).
// pages: [{key, seo}], media: [{url, alt, title}]
export function buildOverridesFrom({ pages = [], media = [] } = {}, now = new Date()) {
  const out = { generated: now.toISOString(), pages: {}, media: {} };
  for (const p of pages) {
    if (!p?.key?.startsWith?.('site:')) continue;
    let pagePath;
    try {
      pagePath = pagePathFromKey(p.key);
    } catch {
      continue;
    }
    const f = seoToFields(p.seo);
    const entry = {};
    for (const k of SEO_KEYS) {
      if (k === 'noindex') {
        if (f.noindex) entry.noindex = true;
      } else if (typeof f[k] === 'string' && f[k].trim()) entry[k] = f[k].trim();
    }
    if (Object.keys(entry).length) out.pages[pagePath] = entry;
  }
  for (const m of media) {
    const url = normalizeMediaUrl(m?.url);
    if (!url || !(m.alt || m.title)) continue;
    const e = {};
    if (m.alt) e.alt = m.alt;
    if (m.title) e.title = m.title;
    out.media[url] = e;
  }
  return out;
}

// Liest aus dem Store: store.listPageRecords() -> [{key, seo}] (alternativ listPageSeo), store.listMedia() -> [meta].
async function readStore(store) {
  const list = store?.listPageRecords || store?.listPageSeo;
  const pages = list ? await list.call(store) : [];
  const media = store?.listMedia ? await store.listMedia() : [];
  return { pages: pages || [], media: media || [] };
}

export async function buildOverrides(store, now) {
  return buildOverridesFrom(await readStore(store), now);
}

export async function writeOverridesFile(data, publicDir) {
  await fs.mkdir(publicDir, { recursive: true });
  const file = path.join(publicDir, 'overrides.json');
  const tmp = `${file}.${process.pid}-${randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o644 });
  await fs.rename(tmp, file);
  return file;
}

const website = {
  id: 'website',
  title: 'Website (Angular, statisch)',
  capabilities: ['media', 'pages'],
  ctx: null,

  async init(ctx) {
    this.ctx = ctx;
    this.cfg = cfgOf(ctx);
  },

  _cfg() {
    return this.cfg || cfgOf(this.ctx);
  },

  async _root() {
    const { siteDir } = this._cfg();
    if (!siteDir) throw new Error('SITE_DIR ist nicht gesetzt.');
    return fs.realpath(siteDir);
  },

  async ready() {
    try {
      const root = await this._root();
      await fs.access(path.join(root, 'home', 'index.html'), fs.constants.R_OK | fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  },

  async listPages() {
    const root = await this._root();
    const items = [];
    for (const p of SITE_PAGES) {
      const item = { key: `site:${p}`, kind: 'site', url: p, title: '', status: 'missing', seo: {} };
      try {
        const html = await fs.readFile(fileForPath(root, p), 'utf8');
        const h = readHead(html);
        item.title = h.title;
        item.status = 'published';
        item.seo = headToSeo(h);
      } catch {
        /* Seite (z. B. /blog/) liegt nicht im Release */
      }
      items.push(item);
    }
    return items;
  },

  async getPage(key) {
    const root = await this._root();
    const p = pagePathFromKey(key);
    const html = await fs.readFile(fileForPath(root, p), 'utf8');
    const h = readHead(html);
    return { title: h.title, status: 'published', url: p, html, seo: headToSeo(h), current: h };
  },

  async applyPageSeo(key, seo, opts = {}) {
    const label = key;
    let pagePath;
    try {
      pagePath = pagePathFromKey(key);
      const cfg = this._cfg();
      const root = await this._root();
      const file = fileForPath(root, pagePath);
      const html = await fs.readFile(file, 'utf8');
      const res = patchHead(html, seoToFields(seo));
      if (res.changed) {
        await backupAndWrite(file, res.html, { root, backupDir: cfg.backupDir, stamp: opts.stamp || stampNow() });
      }
      return [{ label, url: pagePath, changed: res.changed }];
    } catch (e) {
      return [{ label, url: pagePath || key, changed: 0, error: e.message }];
    }
  },

  async findMediaUsage(url) {
    const want = normalizeMediaUrl(url);
    if (!want) return [];
    const root = await this._root();
    const out = [];
    for (const file of await walkHtml(root)) {
      let html;
      try {
        html = await fs.readFile(file, 'utf8');
      } catch {
        continue;
      }
      if (!html.includes(want.replace(/^\//, ''))) continue;
      if (patchImages(html, { [want]: { alt: 'x' } }).matched) {
        out.push({ label: pageUrlOf(root, file), url: pageUrlOf(root, file), ref: path.relative(root, file) });
      }
    }
    return out;
  },

  async applyMedia(meta, opts = {}) {
    const want = normalizeMediaUrl(meta?.url);
    if (!want) return [{ label: 'Website', url: '', changed: 0, error: 'Keine Bildadresse.' }];
    if (!(meta.alt || meta.title)) return [];
    const cfg = this._cfg();
    const root = await this._root();
    const stamp = opts.stamp || stampNow();
    const targets = [];
    for (const file of await walkHtml(root)) {
      const label = pageUrlOf(root, file);
      try {
        const html = await fs.readFile(file, 'utf8');
        if (!html.includes(want.replace(/^\//, ''))) continue;
        const res = patchImages(html, { [want]: { alt: meta.alt, title: meta.title } });
        if (!res.matched) continue;
        if (res.changed) await backupAndWrite(file, res.html, { root, backupDir: cfg.backupDir, stamp });
        targets.push({ label, url: label, changed: res.changed });
      } catch (e) {
        targets.push({ label, url: label, changed: 0, error: e.message });
      }
    }
    return targets;
  },

  // Release-Hook: alle gespeicherten Overrides auf den aktuellen Release anwenden.
  // data = {pages:[{key,seo}], media:[meta]}, sonst aus ctx.store.
  async applyAll(data) {
    const cfg = this._cfg();
    const src = data || (await readStore(this.ctx?.store));
    const stamp = stampNow();
    const results = [];
    for (const p of src.pages) {
      if (!p?.key?.startsWith?.('site:')) continue;
      results.push({ key: p.key, targets: await this.applyPageSeo(p.key, p.seo, { stamp }) });
    }
    for (const m of src.media) {
      results.push({ key: `media:${m.url}`, targets: await this.applyMedia(m, { stamp }) });
    }
    let overrides = null;
    try {
      overrides = await writeOverridesFile(buildOverridesFrom(src), cfg.publicDir);
    } catch (e) {
      results.push({ key: 'overrides.json', targets: [{ label: 'overrides.json', url: '', changed: 0, error: e.message }] });
    }
    const changed = results.reduce((n, r) => n + r.targets.reduce((m, t) => m + (t.changed || 0), 0), 0);
    const errors = results.reduce((n, r) => n + r.targets.filter((t) => t.error).length, 0);
    return { changed, errors, overrides, results };
  },
};

function headToSeo(h) {
  return {
    focusKeyphrase: '',
    metaTitle: h.title,
    metaDescription: h.description,
    canonical: h.canonical,
    noindex: h.noindex,
    ogTitle: h.ogTitle,
    ogDescription: h.ogDescription,
    ogImage: h.ogImage,
    twitterTitle: h.twitterTitle,
    twitterDescription: h.twitterDescription,
    twitterImage: h.twitterImage,
  };
}

export default website;
