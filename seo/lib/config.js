import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export function version() {
  try { return JSON.parse(fs.readFileSync(path.join(HERE, '..', 'package.json'), 'utf8')).version; } catch { return '0.0.0'; }
}

export function loadConfig(env = process.env) {
  const dataDir = env.DATA_DIR || '/data';
  return {
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 2372),
    dataDir,
    publicDir: path.join(dataDir, 'public'),
    siteDir: env.SITE_DIR || '',
    siteHost: env.SITE_HOST || 'nexpt.ch',
    siteHttpBase: env.SITE_HTTP_BASE || 'http://127.0.0.1',
    ghostUrl: env.GHOST_URL || 'http://127.0.0.1:2368',
    ghostAdminKey: env.GHOST_ADMIN_KEY || '', // Geheimnis: nie loggen
    version: version(),
  };
}

/** Konfiguration ohne Geheimnisse, für Logs und /health. */
export function publicConfig(c) {
  const { ghostAdminKey, ...rest } = c;
  return { ...rest, ghostAdminKeySet: !!ghostAdminKey };
}
