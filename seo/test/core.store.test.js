import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openStore, emptySeo, SCHEMA_VERSION } from '../lib/store.js';
import { writeOverrides, buildOverrides } from '../lib/overrides.js';
import { normalizeMediaUrl, cleanMediaMeta } from '../lib/media.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'seo-test-'));

test('Medien speichern, neu laden, Zeitstempel', () => {
  const dir = tmp();
  const s = openStore({ dir });
  const m = s.setMedia('/assets/a.webp', { alt: 'Alt', title: 'T', caption: '', description: '' });
  assert.ok(m.updatedAt);
  assert.equal(m.appliedAt, null);
  s.markMediaApplied('/assets/a.webp');
  assert.ok(s.getMedia('/assets/a.webp').appliedAt);
  s.setMedia('/assets/a.webp', { alt: 'Alt', title: 'T', caption: '', description: '' });
  assert.ok(s.getMedia('/assets/a.webp').appliedAt, 'unverändert bleibt angewendet');
  s.setMedia('/assets/a.webp', { alt: 'Neu', title: 'T', caption: '', description: '' });
  assert.equal(s.getMedia('/assets/a.webp').appliedAt, null, 'Änderung setzt appliedAt zurück');
  const s2 = openStore({ dir });
  assert.equal(s2.getMedia('/assets/a.webp').alt, 'Neu');
  assert.equal(s2.counts().schemaVersion, SCHEMA_VERSION);
});

test('Seiten-SEO, Scores, Keyphrasen', () => {
  const s = openStore({ dir: tmp() });
  s.setPageSeo('site:/work/hr/', { ...emptySeo(), focusKeyphrase: 'HR Software', metaTitle: 'x' });
  s.setScores('site:/work/hr/', { seo: 'ok', readability: 'good' });
  assert.equal(s.getScores('site:/work/hr/').seo, 'ok');
  assert.equal(s.getScores('site:/nirgends').seo, 'none');
  assert.deepEqual(s.allKeyphrases(), [{ key: 'site:/work/hr/', keyphrase: 'HR Software' }]);
});

test('Atomares Schreiben: keine Temp-Dateien, .bak vorhanden', () => {
  const dir = tmp();
  const s = openStore({ dir });
  s.setMedia('/a.png', { alt: '1', title: '', caption: '', description: '' });
  s.setMedia('/a.png', { alt: '2', title: '', caption: '', description: '' });
  const files = fs.readdirSync(dir);
  assert.ok(files.includes('seo.json') && files.includes('seo.json.bak'));
  assert.ok(!files.some((f) => f.endsWith('.tmp')));
});

test('defekte Datei: Rückfall auf .bak, sonst leer, nichts geht verloren', () => {
  const dir = tmp();
  const s = openStore({ dir });
  s.setMedia('/a.png', { alt: '1', title: '', caption: '', description: '' });
  s.setMedia('/b.png', { alt: '2', title: '', caption: '', description: '' });
  fs.writeFileSync(path.join(dir, 'seo.json'), '{kaputt');
  const s2 = openStore({ dir, log: () => {} });
  assert.equal(s2.getMedia('/a.png')?.alt, '1');
  assert.ok(fs.readdirSync(dir).some((f) => f.includes('.corrupt-')));
  const dir2 = tmp();
  fs.writeFileSync(path.join(dir2, 'seo.json'), 'Müll');
  assert.equal(openStore({ dir: dir2, log: () => {} }).counts().media, 0);
});

test('Export und Import', () => {
  const s = openStore({ dir: tmp() });
  s.setMedia('/a.png', { alt: 'x', title: '', caption: '', description: '' });
  s.setPageSeo('ghost:post:abc', { ...emptySeo(), metaTitle: 'T' });
  const dump = JSON.parse(JSON.stringify(s.exportData()));
  const t = openStore({ dir: tmp() });
  t.importData(dump);
  assert.equal(t.getMedia('/a.png').alt, 'x');
  assert.equal(t.getPageSeo('ghost:post:abc').metaTitle, 'T');
  assert.throws(() => t.importData({ schemaVersion: 99, media: {}, pages: {} }), /Schema-Version/);
  assert.throws(() => t.importData({ schemaVersion: 1, media: { 'ohne-slash': {} }, pages: {} }));
  assert.throws(() => t.importData(null));
});

test('readOnly schreibt nichts', () => {
  const dir = tmp();
  const s = openStore({ dir, readOnly: true });
  s.setMedia('/a.png', { alt: 'x', title: '', caption: '', description: '' });
  assert.ok(!fs.existsSync(path.join(dir, 'seo.json')));
});

test('overrides.json: nur gesetzte Felder, Medien mit Alt, atomar geschrieben', () => {
  const dir = tmp();
  const s = openStore({ dir });
  s.setPageSeo('site:/work/hr/', { ...emptySeo(), metaTitle: 'Titel', noindex: true });
  s.setPageSeo('ghost:post:abc', { ...emptySeo(), metaTitle: 'Nicht für die Website' });
  s.setPageSeo('site:/work/faq/', emptySeo());
  s.setMedia('/assets/a.webp', { alt: 'Alt', title: '', caption: '', description: '' });
  s.setMedia('/assets/b.webp', { alt: '', title: 'nur Titel', caption: '', description: '' });
  const pub = path.join(dir, 'public');
  writeOverrides(s, pub);
  const j = JSON.parse(fs.readFileSync(path.join(pub, 'overrides.json'), 'utf8'));
  assert.deepEqual(Object.keys(j.pages), ['/work/hr/']);
  assert.deepEqual(j.pages['/work/hr/'], { title: 'Titel', noindex: true });
  assert.deepEqual(j.media, { '/assets/a.webp': { alt: 'Alt' } });
  assert.ok(j.generated);
  assert.ok(!fs.readdirSync(pub).some((f) => f.endsWith('.tmp')));
  assert.deepEqual(buildOverrides(s).pages, j.pages);
});

test('Bildadressen normalisieren', () => {
  const n = normalizeMediaUrl;
  assert.equal(n('/content/images/size/w600/2026/10/x.png'), '/content/images/2026/10/x.png');
  assert.equal(n('https://nexpt.ch/content/images/size/w1000/format/webp/2026/10/x.png?v=3'), '/content/images/2026/10/x.png');
  assert.equal(n('__GHOST_URL__/content/images/2026/10/x.png'), '/content/images/2026/10/x.png');
  assert.equal(n('//nexpt.ch/assets/a.png'), '/assets/a.png');
  assert.equal(n('/assets/christian-heusser.webp'), '/assets/christian-heusser.webp');
  assert.equal(n('http://127.0.0.1:2368/content/images/a.png#x'), '/content/images/a.png');
  for (const bad of ['', 'x.png', '/a/../b.png', '/a"b', null, 5, '/' + 'a'.repeat(700)]) assert.equal(n(bad), null, String(bad));
});

test('Medien-Metadaten bereinigen und begrenzen', () => {
  assert.equal(cleanMediaMeta({ alt: '<script>x</script>Hallo <b>Welt</b>' }).value.alt, 'xHallo Welt');
  assert.match(cleanMediaMeta({ alt: 'a'.repeat(301) }).error, /alt/);
  assert.match(cleanMediaMeta({ title: 'a'.repeat(121) }).error, /title/);
  assert.match(cleanMediaMeta({ caption: 'a'.repeat(501) }).error, /caption/);
  assert.match(cleanMediaMeta({ description: 'a'.repeat(1001) }).error, /description/);
  assert.equal(cleanMediaMeta({ alt: 'a'.repeat(300) }).error, undefined);
  assert.match(cleanMediaMeta({ alt: 5 }).error, /Text/);
});
