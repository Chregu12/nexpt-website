// Einstieg: startet den HTTP-Dienst. Lauscht nur auf localhost (Standard 127.0.0.1:2372).
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, publicConfig } from './lib/config.js';
import { openStore } from './lib/store.js';
import { makeFetchHtml } from './lib/fetch.js';
import { createRegistry } from './connectors/index.js';
import { createApp } from './lib/app.js';

export function makeLogger() {
  return (level, msg, extra = {}) => {
    const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...extra });
    (level === 'error' || level === 'warn' ? process.stderr : process.stdout).write(line + '\n');
  };
}

export async function start(config = loadConfig(), log = makeLogger(), opts = {}) {
  const store = openStore({ dir: config.dataDir, log });
  const fetchHtml = makeFetchHtml(config);
  const registry = createRegistry({ config, log, store, fetchHtml }, { known: opts.known, extra: opts.extra });
  await registry.init();
  const app = createApp({ config, store, registry, fetchHtml, log });
  const server = http.createServer({ maxHeaderSize: 16 * 1024 }, (req, res) => { app.handle(req, res); });
  server.headersTimeout = 10000;
  server.requestTimeout = 30000;
  server.keepAliveTimeout = 5000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(config.port, config.host, resolve); });
  log('info', 'nexpt-seo gestartet', { host: config.host, port: server.address().port, version: config.version, config: publicConfig(config) });
  return { server, store, registry, app, config };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const log = makeLogger();
  // Ein fehlerhafter Connector darf den Dienst nie beenden.
  process.on('unhandledRejection', (e) => log('error', 'unhandledRejection', { detail: String(e && e.message || e) }));
  process.on('uncaughtException', (e) => log('error', 'uncaughtException', { detail: String(e && e.message || e) }));
  const { server } = await start(loadConfig(), log);
  const stop = () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
