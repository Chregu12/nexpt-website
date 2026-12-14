import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync, chmodSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import website, { pagePathFromKey, buildOverridesFrom, buildOverrides } from '../connectors/website.js';
import { readHead } from '../lib/htmlpatch.js';

const dist = join(dirname(fileURLToPath(import.meta.url)), '../../angular/dist/nexpt-angular/browser');
const pages = ['home', 'work/hr', 'work/faq'];
const haveDist = pages.every((p) => existsSync(join(dist, p, 'index.html')));

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'nexpt-site-'));
  const release = join(base, 'releases', 'r1');
  for (const p of pages) {
    mkdirSync(join(release, p), { recursive: true });
    copyFileSync(join(dist, p, 'index.html'), join(release, p, 'index.html'));
  }
  symlinkSync(release, join(base, 'current'));
  const cfg = { siteDir: join(base, 'current'), backupDir: join(base, 'backup'), publicDir: join(base, 'public') };
  return { base, release, cfg };
}

test('pagePathFromKey prüft Schlüssel', () => {
  assert.equal(pagePathFromKey('site:/work/hr/'), '/work/hr/');
  assert.equal(pagePathFromKey('site:/home/'), '/home');
  for (const k of ['ghost:post:1', 'site:work', 'site:/../etc/', 'site://x', 'site:/a b/', 5]) {
    assert.throws(() => pagePathFromKey(k));
  }
});

test('buildOverrides lässt leere Felder weg und normalisiert Medien', async () => {
  const o = buildOverridesFrom({
    pages: [
      { key: 'site:/work/hr/', seo: { metaTitle: 'T', metaDescription: ' ', noindex: true, ogImage: 'https://x/y.png' } },
      { key: 'ghost:post:1', seo: { metaTitle: 'nein' } },
      { key: 'site:/work/faq/', seo: {} },
    ],
    media: [{ url: 'https://nexpt.ch/assets/a.webp', alt: 'A' }, { url: '/assets/leer.webp', alt: '' }],
  });
  assert.deepEqual(o.pages, { '/work/hr/': { title: 'T', noindex: true, ogImage: 'https://x/y.png' } });
  assert.deepEqual(o.media, { '/assets/a.webp': { alt: 'A' } });
  const viaStore = await buildOverrides({ listPageSeo: () => [], listMedia: async () => [] });
  assert.deepEqual(viaStore.pages, {});
});

test('Website: Seiten-SEO patchen, Backup, Dateirechte, Idempotenz', { skip: !haveDist }, async () => {
  const { release, cfg } = setup();
  const file = join(release, 'work/hr/index.html');
  chmodSync(file, 0o640);
  const original = readFileSync(file, 'utf8');
  await website.init({ config: cfg });
  assert.equal(await website.ready(), true);

  const seo = { metaTitle: 'Neu: HR', metaDescription: 'Beschreibung & mehr', noindex: true, ogTitle: 'OG' };
  const [t] = await website.applyPageSeo('site:/work/hr/', seo);
  assert.equal(t.error, undefined);
  assert.ok(t.changed >= 4);
  const h = readHead(readFileSync(file, 'utf8'));
  assert.equal(h.title, 'Neu: HR');
  assert.equal(h.noindex, true);
  assert.equal(statSync(file).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(join(release, 'work/hr')), ['index.html']);

  const stamps = readdirSync(cfg.backupDir);
  assert.equal(stamps.length, 1);
  assert.equal(readFileSync(join(cfg.backupDir, stamps[0], 'work/hr/index.html'), 'utf8'), original);

  const [again] = await website.applyPageSeo('site:/work/hr/', seo);
  assert.equal(again.changed, 0);
  assert.equal(readdirSync(cfg.backupDir).length, 1);

  const page = await website.getPage('site:/work/hr/');
  assert.equal(page.seo.metaTitle, 'Neu: HR');
  rmSync(dirname(release), { recursive: true, force: true });
});

test('Website: Fehler bei ungültigen Eingaben und fehlenden Seiten', { skip: !haveDist }, async () => {
  const { base, cfg } = setup();
  await website.init({ config: cfg });
  const [a] = await website.applyPageSeo('site:/../../etc/', { metaTitle: 'x' });
  assert.match(a.error, /Ungültig/);
  const [b] = await website.applyPageSeo('site:/blog/', { metaTitle: 'x' });
  assert.ok(b.error);
  const [c] = await website.applyPageSeo('quatsch', {});
  assert.ok(c.error);
  rmSync(base, { recursive: true, force: true });
});

test('Website: Medien-Alt-Texte und applyAll', { skip: !haveDist }, async () => {
  const { base, release, cfg } = setup();
  await website.init({ config: cfg });
  const hr = readFileSync(join(release, 'work/hr/index.html'), 'utf8');
  const m = /<img src="(\/assets\/[^"]+)"/.exec(hr);
  assert.ok(m, 'Fixture hat ein Bild');
  const use = await website.findMediaUsage(m[1]);
  assert.ok(use.some((u) => u.url === '/work/hr/'));
  const targets = await website.applyMedia({ url: 'https://nexpt.ch' + m[1], alt: 'Neuer Alt', title: 'Neuer Titel' });
  assert.ok(targets.length >= 1 && targets.every((t) => !t.error));
  assert.match(readFileSync(join(release, 'work/hr/index.html'), 'utf8'), /alt="Neuer Alt"/);
  assert.equal((await website.applyMedia({ url: m[1], alt: 'Neuer Alt', title: 'Neuer Titel' })).every((t) => t.changed === 0), true);

  const r = await website.applyAll({
    pages: [{ key: 'site:/work/faq/', seo: { metaTitle: 'FAQ neu' } }],
    media: [{ url: m[1], alt: 'Neuer Alt', title: 'Neuer Titel' }],
  });
  assert.equal(r.errors, 0);
  assert.equal(readHead(readFileSync(join(release, 'work/faq/index.html'), 'utf8')).title, 'FAQ neu');
  const ov = JSON.parse(readFileSync(join(cfg.publicDir, 'overrides.json'), 'utf8'));
  assert.equal(ov.pages['/work/faq/'].title, 'FAQ neu');
  assert.equal(ov.media[m[1]].alt, 'Neuer Alt');
  const r2 = await website.applyAll({ pages: [{ key: 'site:/work/faq/', seo: { metaTitle: 'FAQ neu' } }], media: [] });
  assert.equal(r2.changed, 0);
  rmSync(base, { recursive: true, force: true });
});
