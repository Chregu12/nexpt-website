// Erzeugt die öffentliche overrides.json aus dem Speicher und schreibt sie atomar nach <DATA_DIR>/public/.
import fs from 'node:fs';
import path from 'node:path';

export function buildOverrides(store) {
  const pages = {};
  for (const rec of store.listPageRecords()) {
    if (!rec.key.startsWith('site:')) continue;
    const s = store.getPageSeo(rec.key);
    const o = {};
    if (s.metaTitle) o.title = s.metaTitle;
    if (s.metaDescription) o.description = s.metaDescription;
    if (s.canonical) o.canonical = s.canonical;
    if (s.noindex) o.noindex = true;
    if (s.ogTitle) o.ogTitle = s.ogTitle;
    if (s.ogDescription) o.ogDescription = s.ogDescription;
    if (s.ogImage) o.ogImage = s.ogImage;
    if (s.twitterTitle) o.twitterTitle = s.twitterTitle;
    if (s.twitterDescription) o.twitterDescription = s.twitterDescription;
    if (s.twitterImage) o.twitterImage = s.twitterImage;
    if (Object.keys(o).length) pages[rec.key.slice(5)] = o;
  }
  const media = {};
  for (const m of store.listMedia()) if (m.alt) media[m.url] = { alt: m.alt };
  return { generated: new Date().toISOString(), pages, media };
}

export function writeOverrides(store, publicDir) {
  const data = buildOverrides(store);
  fs.mkdirSync(publicDir, { recursive: true, mode: 0o755 });
  const file = path.join(publicDir, 'overrides.json');
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o644);
  try { fs.writeSync(fd, JSON.stringify(data)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  return data;
}
