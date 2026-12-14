// Speicher: eine JSON-Datei mit atomarem Schreiben.
//
// Entscheidung gegen SQLite: Das eingebaute node:sqlite ist in Node 22 noch experimentell (gibt Warnungen aus,
// vor 22.13 nur mit Flag). Die Datenmenge ist klein (einige hundert Bilder, wenige Dutzend Seiten), also genügt
// eine JSON-Datei, die komplett im Speicher gehalten wird. Schreiben: Temp-Datei im selben Ordner, fsync, rename,
// dazu eine .bak-Kopie des vorherigen Stands. Ein Absturz mitten im Schreiben lässt immer eine gültige Datei zurück.
//
// Tabellen: media_meta (media), page_seo (pages), analysis_cache/scores (pages[key].scores).

import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA_VERSION = 1;

export const SEO_FIELDS = ['focusKeyphrase', 'metaTitle', 'metaDescription', 'canonical', 'noindex', 'ogTitle', 'ogDescription', 'ogImage', 'twitterTitle', 'twitterDescription', 'twitterImage'];

export function emptySeo() {
  return { focusKeyphrase: '', metaTitle: '', metaDescription: '', canonical: '', noindex: false, ogTitle: '', ogDescription: '', ogImage: '', twitterTitle: '', twitterDescription: '', twitterImage: '' };
}

export function normalizeSeo(input) {
  const out = emptySeo();
  for (const f of SEO_FIELDS) {
    if (!input || input[f] === undefined || input[f] === null) continue;
    out[f] = f === 'noindex' ? input[f] === true : String(input[f]);
  }
  return out;
}

export function seoIsEmpty(seo) {
  return SEO_FIELDS.every((f) => (f === 'noindex' ? !seo[f] : !String(seo[f] || '').trim()));
}

function emptyData() {
  return { schemaVersion: SCHEMA_VERSION, media: {}, pages: {} };
}

function validateData(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('Kein Objekt');
  if (d.schemaVersion !== SCHEMA_VERSION) throw new Error(`Schema-Version ${d.schemaVersion} wird nicht unterstützt (erwartet ${SCHEMA_VERSION})`);
  if (!d.media || typeof d.media !== 'object' || Array.isArray(d.media)) throw new Error('media fehlt');
  if (!d.pages || typeof d.pages !== 'object' || Array.isArray(d.pages)) throw new Error('pages fehlt');
  for (const [k, m] of Object.entries(d.media)) {
    if (!k.startsWith('/') || !m || typeof m !== 'object') throw new Error(`Ungültiger Medieneintrag ${k}`);
  }
  for (const [k, p] of Object.entries(d.pages)) {
    if (!/^(site:\/|ghost:(post|page):)/.test(k) || !p || typeof p !== 'object') throw new Error(`Ungültiger Seiteneintrag ${k}`);
  }
  return d;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function openStore({ dir, readOnly = false, log = () => {} }) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, 'seo.json');
  const bak = file + '.bak';
  let data;
  const listeners = [];

  function load() {
    for (const f of [file, bak]) {
      if (!fs.existsSync(f)) continue;
      try {
        const d = validateData(readJson(f));
        if (f === bak) log('warn', 'seo.json war defekt, Stand aus .bak geladen');
        return d;
      } catch (e) {
        log('error', `Speicherdatei ${path.basename(f)} unbrauchbar`, { detail: String(e.message) });
        if (!readOnly && f === file) {
          try { fs.renameSync(file, `${file}.corrupt-${Date.now()}`); } catch { /* ignorieren */ }
        }
      }
    }
    return emptyData();
  }
  data = load();

  function persist() {
    if (readOnly) return;
    const tmp = `${file}.${process.pid}.tmp`;
    const fd = fs.openSync(tmp, 'w', 0o600);
    try {
      fs.writeSync(fd, JSON.stringify(data));
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    if (fs.existsSync(file)) { try { fs.copyFileSync(file, bak); } catch { /* ignorieren */ } }
    fs.renameSync(tmp, file);
  }

  function changed(what) {
    persist();
    for (const fn of listeners) { try { fn(what); } catch (e) { log('error', 'Änderungs-Listener fehlgeschlagen', { detail: String(e.message) }); } }
  }

  const now = () => new Date().toISOString();

  return {
    file,
    readOnly,
    onChange(fn) { listeners.push(fn); },

    // media_meta
    getMedia(url) { return data.media[url] ? { url, ...data.media[url] } : null; },
    listMedia() { return Object.entries(data.media).map(([url, m]) => ({ url, alt: '', title: '', caption: '', description: '', updatedAt: null, appliedAt: null, ...m })).sort((a, b) => a.url.localeCompare(b.url)); },
    setMedia(url, meta) {
      const prev = data.media[url] || {};
      data.media[url] = { alt: meta.alt, title: meta.title, caption: meta.caption, description: meta.description, updatedAt: now(), appliedAt: prev.appliedAt && sameMeta(prev, meta) ? prev.appliedAt : null };
      changed('media');
      return { url, ...data.media[url] };
    },
    markMediaApplied(url) {
      if (!data.media[url]) return;
      data.media[url].appliedAt = now();
      changed('media-applied');
    },
    deleteMedia(url) { if (data.media[url]) { delete data.media[url]; changed('media'); } },

    // page_seo
    getPageRecord(key) { return data.pages[key] ? { key, ...data.pages[key] } : null; },
    getPageSeo(key) { return normalizeSeo(data.pages[key]?.seo); },
    listPageRecords() { return Object.entries(data.pages).map(([key, p]) => ({ key, ...p })); },
    setPageSeo(key, seo) {
      const prev = data.pages[key] || {};
      const n = normalizeSeo(seo);
      const same = JSON.stringify(normalizeSeo(prev.seo)) === JSON.stringify(n);
      data.pages[key] = { ...prev, seo: n, updatedAt: same ? (prev.updatedAt || now()) : now(), appliedAt: same ? prev.appliedAt || null : null };
      changed('page');
      return normalizeSeo(n);
    },
    markPageApplied(key) {
      if (!data.pages[key]) data.pages[key] = { seo: emptySeo(), updatedAt: now() };
      data.pages[key].appliedAt = now();
      changed('page-applied');
    },
    allKeyphrases() {
      return Object.entries(data.pages).filter(([, p]) => p.seo?.focusKeyphrase).map(([key, p]) => ({ key, keyphrase: p.seo.focusKeyphrase }));
    },

    // Analyse-Zwischenspeicher (nur Bewertungen)
    setScores(key, scores) {
      if (!data.pages[key]) data.pages[key] = { seo: emptySeo(), updatedAt: null };
      data.pages[key].scores = { seo: scores.seo, readability: scores.readability, analyzedAt: now() };
      persist(); // keine Listener: Bewertungen ändern die Overrides nicht
    },
    getScores(key) {
      const s = data.pages[key]?.scores;
      return s ? { ...s } : { seo: 'none', readability: 'none', analyzedAt: null };
    },

    // Sicherung
    exportData() { return JSON.parse(JSON.stringify(data)); },
    importData(obj) {
      const d = validateData(obj);
      data = JSON.parse(JSON.stringify(d));
      changed('import');
    },
    counts() { return { media: Object.keys(data.media).length, pages: Object.keys(data.pages).length, schemaVersion: SCHEMA_VERSION }; },
    reload() { data = load(); },
  };
}

function sameMeta(a, b) {
  return a.alt === b.alt && a.title === b.title && a.caption === b.caption && a.description === b.description;
}

export { validateData };
