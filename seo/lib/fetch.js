// Holt ausgeliefertes HTML der eigenen Website (nur nexpt.ch, über localhost mit Host-Header).
import http from 'node:http';
import https from 'node:https';
import { MAX_HTML } from './html.js';

/** Erlaubt nur Pfade der eigenen Website oder absolute URLs mit dem Website-Host. */
export function makeFetchHtml(config) {
  const base = new URL(config.siteHttpBase);
  return async function fetchHtml(url, { timeoutMs = 10000, redirects = 3 } = {}) {
    let target;
    try {
      if (/^https?:\/\//i.test(url)) {
        const u = new URL(url);
        if (![config.siteHost, 'www.' + config.siteHost].includes(u.hostname.toLowerCase())) throw new Error('Nur Adressen der eigenen Website sind erlaubt');
        target = u.pathname + u.search;
      } else if (url.startsWith('/') && !url.startsWith('//')) target = url;
      else throw new Error('Ungültige Adresse');
    } catch (e) { throw new Error(e.message || 'Ungültige Adresse'); }
    for (let hop = 0; hop <= redirects; hop++) {
      const res = await new Promise((resolve, reject) => {
        const lib = base.protocol === 'https:' ? https : http;
        const req = lib.request({
          hostname: base.hostname, port: base.port || (base.protocol === 'https:' ? 443 : 80), path: target, method: 'GET',
          headers: { Host: config.siteHost, Accept: 'text/html', 'User-Agent': 'nexpt-seo/1', 'X-Forwarded-Proto': 'https' },
          timeout: timeoutMs, servername: config.siteHost,
        }, (r) => {
          const chunks = [];
          let size = 0;
          r.on('data', (c) => { size += c.length; if (size > MAX_HTML) { req.destroy(new Error('Antwort zu gross')); return; } chunks.push(c); });
          r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body: Buffer.concat(chunks).toString('utf8') }));
          r.on('error', reject);
        });
        req.on('timeout', () => req.destroy(new Error('Zeitlimit überschritten')));
        req.on('error', reject);
        req.end();
      });
      if ([301, 302, 303, 307, 308].includes(res.status) && res.headers.location && hop < redirects) {
        try {
          const loc = new URL(res.headers.location, 'https://' + config.siteHost);
          if (loc.hostname.toLowerCase().replace(/^www\./, '') !== config.siteHost) throw new Error('Weiterleitung auf fremden Host');
          target = loc.pathname + loc.search;
          continue;
        } catch (e) { throw new Error(e.message); }
      }
      if (res.status !== 200) throw new Error(`Seite antwortet mit Status ${res.status}`);
      return { status: res.status, html: res.body, url: target };
    }
    throw new Error('Zu viele Weiterleitungen');
  };
}
