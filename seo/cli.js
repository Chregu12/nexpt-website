#!/usr/bin/env node
// Kommandozeile im Container: docker exec nexpt-seo node cli.js <befehl>
//   status                  Zustand von Speicher und Dienst
//   export [datei]          Sicherung als JSON (stdout, wenn keine Datei)
//   import <datei>          Sicherung einspielen (Dienst danach neu starten)
//   apply-website           Overrides in die Website-Dateien schreiben (website-Connector)
//   analyze <url|key> [--keyphrase "…"]   Analyse im Terminal
import fs from 'node:fs';
import http from 'node:http';
import { loadConfig } from './lib/config.js';
import { openStore, validateData } from './lib/store.js';
import { makeFetchHtml } from './lib/fetch.js';
import { createRegistry } from './connectors/index.js';
import { SITE_PAGES, validKey } from './lib/sitepages.js';
import { analyze } from './lib/analyze/index.js';
import { seoIsEmpty } from './lib/store.js';

const config = loadConfig();
const quiet = (level, msg, extra) => { if (level === 'error' || level === 'warn') process.stderr.write(`${level}: ${msg} ${extra ? JSON.stringify(extra) : ''}\n`); };
const out = (s = '') => process.stdout.write(s + '\n');

function getJson(path) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: config.port, path, timeout: 3000 }, (r) => {
      let b = '';
      r.on('data', (c) => (b += c));
      r.on('end', () => { try { resolve(JSON.parse(b)); } catch { resolve(null); } });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function makeRegistry(store) {
  const fetchHtml = makeFetchHtml(config);
  const registry = createRegistry({ config, log: quiet, store, fetchHtml });
  await registry.init();
  return { registry, fetchHtml };
}

const cmds = {
  async status() {
    const store = openStore({ dir: config.dataDir, readOnly: true, log: quiet });
    const c = store.counts();
    out(`Speicher: ${store.file}`);
    out(`Schema-Version: ${c.schemaVersion}, Bilder: ${c.media}, Seiten: ${c.pages}`);
    const h = await getJson('/v1/health');
    if (!h) { out(`Dienst: läuft nicht auf 127.0.0.1:${config.port}`); return 1; }
    out(`Dienst: läuft (Version ${h.version})`);
    for (const x of h.connectors) out(`  ${x.ready ? 'bereit ' : 'NICHT  '} ${x.id}${x.detail ? ': ' + x.detail : ''}`);
    return 0;
  },

  async export(file) {
    const store = openStore({ dir: config.dataDir, readOnly: true, log: quiet });
    const json = JSON.stringify(store.exportData(), null, 2) + '\n';
    if (file) { fs.writeFileSync(file, json, { mode: 0o600 }); out(`Geschrieben: ${file}`); } else process.stdout.write(json);
    return 0;
  },

  async import(file) {
    if (!file) { process.stderr.write('Datei fehlt\n'); return 1; }
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    validateData(data);
    const store = openStore({ dir: config.dataDir, log: quiet });
    store.importData(data);
    out(`Eingespielt: ${Object.keys(data.media).length} Bilder, ${Object.keys(data.pages).length} Seiten. Starte den Dienst neu (docker restart nexpt-seo), damit er den neuen Stand lädt.`);
    return 0;
  },

  async 'apply-website'() {
    // Nur lesend auf den Speicher: der laufende Dienst bleibt alleiniger Schreiber.
    const store = openStore({ dir: config.dataDir, readOnly: true, log: quiet });
    const { registry } = await makeRegistry(store);
    const info = (await registry.list()).find((c) => c.id === 'website');
    if (!info || !info.ready) { out(`Website-Connector nicht bereit: ${info ? info.detail : 'nicht registriert'}`); return 2; }
    let changed = 0, errors = 0;
    const report = (label, targets) => {
      for (const t of targets || []) {
        changed += Number(t.changed) || 0;
        if (t.error) { errors++; out(`  Fehler ${label} ${t.label || ''}: ${t.error}`); }
      }
    };
    for (const p of SITE_PAGES) {
      const seo = store.getPageSeo(p.key);
      if (seoIsEmpty(seo)) continue;
      const r = await registry.safeCall('website', 'applyPageSeo', p.key, seo);
      if (r.ok) report(p.key, r.value); else { errors++; out(`  Fehler ${p.key}: ${r.error}`); }
    }
    for (const m of store.listMedia()) {
      if (!m.updatedAt) continue;
      const r = await registry.safeCall('website', 'applyMedia', m);
      if (r.ok) report(m.url, r.value); else { errors++; out(`  Fehler ${m.url}: ${r.error}`); }
    }
    out(`Website angewendet: ${changed} Änderungen, ${errors} Fehler`);
    return errors ? 1 : 0;
  },

  async analyze(target, ...rest) {
    if (!target) { process.stderr.write('Adresse oder Schlüssel fehlt\n'); return 1; }
    const ki = rest.indexOf('--keyphrase');
    const keyphrase = ki >= 0 ? rest[ki + 1] : undefined;
    const store = openStore({ dir: config.dataDir, readOnly: true, log: quiet });
    const { registry, fetchHtml } = await makeRegistry(store);
    let html, url = target, key = null;
    if (validKey(target)) {
      key = target;
      const id = registry.idForKey(key);
      const page = await registry.call(id, 'getPage', key);
      html = page.html; url = page.url || (key.startsWith('site:') ? key.slice(5) : '');
    } else html = (await fetchHtml(target)).html;
    const override = key ? store.getPageSeo(key) : {};
    const used = store.allKeyphrases().filter((u) => u.key !== key);
    const r = analyze({ html, url, focusKeyphrase: keyphrase, override, used, type: key?.startsWith('ghost:post:') ? 'post' : 'page' });
    const sym = { good: 'gut ', ok: 'ok  ', bad: 'BAD ' };
    out(`SEO: ${r.seo.score}, Lesbarkeit: ${r.readability.score}`);
    out(`Wörter ${r.stats.words}, Sätze ${r.stats.sentences}, Flesch ${r.stats.fleschDe ?? '-'}, Keyphrase ${r.stats.keyphraseCount}x (${r.stats.keyphraseDensity} %)`);
    for (const group of [r.seo, r.readability]) for (const i of group.items) out(`${sym[i.status]} ${i.title}: ${i.text}`);
    return 0;
  },
};

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || !cmds[cmd]) {
  process.stderr.write('Befehle: status | export [datei] | import <datei> | apply-website | analyze <url|key> [--keyphrase "…"]\n');
  process.exit(cmd ? 1 : 0);
}
try {
  process.exitCode = await cmds[cmd](...args);
} catch (e) {
  process.stderr.write(`Fehler: ${e.message}\n`);
  process.exitCode = 1;
}
