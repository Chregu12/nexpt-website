// Registry der Connectoren (Ghost, Website, später weitere).
//
// Schnittstelle eines Connectors (ES-Modul, default export):
//   {
//     id: 'ghost',                        // eindeutig, klein geschrieben
//     title: 'Ghost-Blog',
//     capabilities: ['media', 'pages'],
//     async init(ctx)                     // ctx = { config, log, store, fetchHtml }; darf werfen -> Connector bleibt "nicht bereit"
//     async ready()                       // -> true | false | { ready: bool, detail: string }
//     async listPages()                   // -> [{ key, kind, url, title, status }]
//     async getPage(key)                  // -> { title, status, url, html, seo }
//     async applyPageSeo(key, seo)        // -> targets [{ label, url, changed:number, error?:string }]
//     async findMediaUsage(url)           // -> [{ label, url, ref }]
//     async applyMedia(meta)              // -> targets [{ label, url, changed:number, error?:string }]
//   }
//
// Fehlerisolation: Jeder Aufruf läuft mit Zeitlimit und try/catch. Ein Connector kann den Dienst
// weder durch Ausnahmen noch durch hängende Promises blockieren. Fehlt die Datei eines Connectors,
// ist er einfach "nicht bereit" (detail: "Datei fehlt").

import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const KNOWN_CONNECTORS = [
  { id: 'ghost', title: 'Ghost-Blog', file: 'ghost.js' },
  { id: 'website', title: 'Website', file: 'website.js' },
];

export const METHODS = ['init', 'ready', 'listPages', 'getPage', 'applyPageSeo', 'findMediaUsage', 'applyMedia'];

export class ConnectorError extends Error {
  constructor(connectorId, message, cause) {
    super(message);
    this.name = 'ConnectorError';
    this.connectorId = connectorId;
    this.cause = cause;
  }
}

function withTimeout(promise, ms, label) {
  let timer;
  const t = new Promise((_, rej) => {
    timer = setTimeout(() => rej(new Error(`${label}: Zeitlimit von ${ms} ms überschritten`)), ms);
    timer.unref?.();
  });
  return Promise.race([promise, t]).finally(() => clearTimeout(timer));
}

function errMsg(e) {
  const m = e && e.message ? String(e.message) : String(e);
  return m.slice(0, 300);
}

/**
 * @param {object} ctx  { config, log, store, fetchHtml }
 * @param {object} [opts] { known, extra: [connectorObject], dir, timeoutMs }
 */
export function createRegistry(ctx, opts = {}) {
  const known = opts.known || KNOWN_CONNECTORS;
  const dir = opts.dir || HERE;
  const timeoutMs = opts.timeoutMs || 20000;
  const log = ctx.log || (() => {});
  /** id -> { id, title, capabilities, impl|null, loaded, initOk, detail } */
  const entries = new Map();
  let initialized = false;

  function addEntry(id, title, impl, detail) {
    entries.set(id, {
      id, title: title || id,
      capabilities: Array.isArray(impl?.capabilities) ? impl.capabilities.slice() : [],
      impl: impl || null,
      initOk: false,
      detail: detail || '',
    });
  }

  async function loadFile(k) {
    const file = path.join(dir, k.file);
    try {
      const mod = await import(pathToFileURL(file).href);
      const impl = mod.default;
      if (!impl || typeof impl !== 'object') throw new Error('Kein default export (Objekt)');
      if (impl.id && impl.id !== k.id) throw new Error(`id "${impl.id}" passt nicht zu "${k.id}"`);
      addEntry(k.id, impl.title || k.title, impl, '');
    } catch (e) {
      const missing = e && e.code === 'ERR_MODULE_NOT_FOUND' && String(e.message).includes(file);
      addEntry(k.id, k.title, null, missing ? 'Datei fehlt' : `Ladefehler: ${errMsg(e)}`);
      log('warn', `Connector ${k.id} nicht geladen`, { detail: entries.get(k.id).detail });
    }
  }

  async function initEntry(en) {
    if (!en.impl) return;
    try {
      if (typeof en.impl.init === 'function') await withTimeout(Promise.resolve(en.impl.init(ctx)), timeoutMs, `${en.id}.init`);
      en.initOk = true;
      en.detail = '';
    } catch (e) {
      en.initOk = false;
      en.detail = `Init fehlgeschlagen: ${errMsg(e)}`;
      log('warn', `Connector ${en.id} init fehlgeschlagen`, { detail: errMsg(e) });
    }
  }

  async function init() {
    if (initialized) return;
    initialized = true;
    for (const k of known) await loadFile(k);
    for (const impl of opts.extra || []) {
      if (!impl || !impl.id) continue;
      addEntry(impl.id, impl.title, impl, '');
    }
    for (const en of entries.values()) await initEntry(en);
  }

  /** Nachträglich registrieren (Tests, weitere Connectoren). */
  async function register(impl) {
    if (!impl || !impl.id) throw new Error('Connector ohne id');
    addEntry(impl.id, impl.title, impl, '');
    await initEntry(entries.get(impl.id));
  }

  async function status(en) {
    const base = { id: en.id, title: en.title, ready: false, detail: en.detail || '', capabilities: en.capabilities };
    if (!en.impl || !en.initOk) return base;
    try {
      let r = typeof en.impl.ready === 'function' ? await withTimeout(Promise.resolve(en.impl.ready()), 5000, `${en.id}.ready`) : true;
      if (r && typeof r === 'object') { base.ready = !!r.ready; base.detail = String(r.detail || ''); }
      else { base.ready = !!r; base.detail = base.ready ? '' : 'Nicht bereit'; }
    } catch (e) {
      base.ready = false;
      base.detail = `Fehler: ${errMsg(e)}`;
    }
    return base;
  }

  async function list() {
    const out = [];
    for (const en of entries.values()) out.push(await status(en));
    return out;
  }

  function get(id) { return entries.get(id) || null; }

  /** Ruft eine Methode isoliert auf. Wirft ConnectorError, nie etwas anderes. */
  async function call(id, method, ...args) {
    const en = entries.get(id);
    if (!en) throw new ConnectorError(id, `Connector "${id}" ist nicht registriert`);
    if (!en.impl) throw new ConnectorError(id, `Connector "${id}" ist nicht bereit: ${en.detail || 'nicht geladen'}`);
    if (!en.initOk) throw new ConnectorError(id, `Connector "${id}" ist nicht bereit: ${en.detail || 'Init fehlt'}`);
    if (typeof en.impl[method] !== 'function') throw new ConnectorError(id, `Connector "${id}" kann ${method} nicht`);
    try {
      return await withTimeout(Promise.resolve(en.impl[method](...args)), opts.callTimeoutMs || 60000, `${id}.${method}`);
    } catch (e) {
      log('warn', `Connector ${id}.${method} fehlgeschlagen`, { detail: errMsg(e) });
      throw new ConnectorError(id, errMsg(e), e);
    }
  }

  /** Wie call, aber liefert { ok, value|error } statt zu werfen. */
  async function safeCall(id, method, ...args) {
    try { return { ok: true, value: await call(id, method, ...args) }; }
    catch (e) { return { ok: false, error: errMsg(e) }; }
  }

  /** Alle Connectoren (mit init ok) mit einer Fähigkeit. */
  function withCapability(cap) {
    return [...entries.values()].filter((e) => e.impl && e.initOk && e.capabilities.includes(cap)).map((e) => e.id);
  }

  /** Connector-Id für einen Seiten-Schlüssel ("site:..." -> website, "ghost:..." -> ghost). */
  function idForKey(key) {
    const p = String(key).split(':')[0];
    if (p === 'site') return 'website';
    if (p === 'ghost') return 'ghost';
    return null;
  }

  return { init, register, list, get, call, safeCall, withCapability, idForKey };
}
