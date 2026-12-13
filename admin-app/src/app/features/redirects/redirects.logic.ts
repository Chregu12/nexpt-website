export interface Redirect {
  from: string;
  to: string;
  permanent: boolean;
}

export interface RedirectProblem {
  row: number;
  level: 'error' | 'hint';
  text: string;
}

/** Feste Weiterleitungen aus deploy/nexpt-angular.nginx.conf und deploy/nexpt-discovery.nginx.conf. Nur zur Information. */
export const NGINX_REDIRECTS: { from: string; to: string; source: string }[] = [
  { from: '/work, /work/', to: '/home', source: 'nexpt-angular.nginx.conf' },
  { from: '/home/', to: '/home', source: 'nexpt-angular.nginx.conf' },
  {
    from: '/work/<seite> (ohne Schrägstrich am Ende)',
    to: '/work/<seite>/',
    source: 'nexpt-angular.nginx.conf',
  },
  { from: '/blog', to: '/blog/', source: 'nexpt-angular.nginx.conf' },
  { from: '/rss, /rss/', to: '/blog/rss/', source: 'nexpt-angular.nginx.conf' },
  { from: '/about/', to: '/work/wer-wir-sind/', source: 'nexpt-discovery.nginx.conf' },
  { from: '/coming-soon/', to: '/work/', source: 'nexpt-discovery.nginx.conf' },
];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Liest die Antwort von /redirects/download/. Erwartet JSON-Liste, kennt aber auch das YAML-Format von Ghost (301:/302:). */
export function parseRedirects(raw: unknown): Redirect[] {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch {
      return parseYaml(raw);
    }
  }
  if (!Array.isArray(data)) return [];
  return data
    .filter(isRecord)
    .map((r) => ({
      from: String(r['from'] ?? ''),
      to: String(r['to'] ?? ''),
      permanent: r['permanent'] === true || r['permanent'] === 'true',
    }));
}

function parseYaml(text: string): Redirect[] {
  const out: Redirect[] = [];
  let permanent = true;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line) || !line.trim()) continue;
    const head = /^(301|302):\s*(\{\})?\s*$/.exec(line);
    if (head) {
      permanent = head[1] === '301';
      continue;
    }
    const m =
      /^\s+(?:"([^"]*)"|'([^']*)'|([^:\s][^:]*?)):\s+(?:"([^"]*)"|'([^']*)'|(.+?))\s*$/.exec(line);
    if (m)
      out.push({ from: m[1] ?? m[2] ?? m[3] ?? '', to: m[4] ?? m[5] ?? m[6] ?? '', permanent });
  }
  return out;
}

export function serializeRedirects(list: Redirect[]): string {
  return JSON.stringify(
    list.map((r) => ({ from: r.from.trim(), to: r.to.trim(), permanent: r.permanent })),
    null,
    2,
  );
}

const REGEX_CHARS = /[\^$()*+?[\]{}|\\]/;
const stripSlash = (s: string) => s.replace(/\/+$/, '') || '/';

export function validateRedirects(list: Redirect[]): RedirectProblem[] {
  const out: RedirectProblem[] = [];
  const add = (row: number, level: RedirectProblem['level'], text: string) =>
    out.push({ row, level, text });
  const seen = new Map<string, number>();
  list.forEach((r, row) => {
    const from = r.from.trim(),
      to = r.to.trim();
    if (!from) add(row, 'error', 'Quelle ist leer.');
    if (!to) add(row, 'error', 'Ziel ist leer.');
    if (from) {
      if (!REGEX_CHARS.test(from) && !from.startsWith('/'))
        add(row, 'error', 'Quelle muss mit / beginnen.');
      try {
        new RegExp(from);
      } catch {
        add(row, 'error', 'Quelle ist kein gültiger regulärer Ausdruck.');
      }
      if (REGEX_CHARS.test(from))
        add(
          row,
          'hint',
          'Ghost liest die Quelle als regulären Ausdruck. Sonderzeichen wie ? und . haben dann eine eigene Bedeutung.',
        );
      const key = from;
      if (seen.has(key))
        add(row, 'error', `Doppelt: Quelle steht schon in Zeile ${seen.get(key)! + 1}.`);
      else seen.set(key, row);
    }
    if (from && to && stripSlash(from) === stripSlash(to))
      add(row, 'error', 'Quelle und Ziel sind gleich (Schleife).');
    if (to && !/^(https?:)?\/\//.test(to) && !to.startsWith('/'))
      add(row, 'error', 'Ziel muss mit / oder https:// beginnen.');
  });
  // Ketten und Schleifen über mehrere Einträge (nur einfache Pfade ohne Regex)
  const plain = new Map<string, number>();
  list.forEach((r, i) => {
    const f = stripSlash(r.from.trim());
    if (f && !REGEX_CHARS.test(f) && !plain.has(f)) plain.set(f, i);
  });
  list.forEach((r, row) => {
    const start = stripSlash(r.from.trim());
    if (!start || REGEX_CHARS.test(start)) return;
    const visited = new Set([start]);
    let cur = stripSlash(r.to.trim());
    let hops = 0;
    while (cur && plain.has(cur) && hops < 20) {
      if (visited.has(cur)) {
        add(row, 'error', 'Schleife: Die Weiterleitungen führen im Kreis zurück.');
        return;
      }
      visited.add(cur);
      cur = stripSlash(list[plain.get(cur)!].to.trim());
      hops++;
    }
    if (hops > 0 && !out.some((p) => p.row === row && p.text.startsWith('Schleife')))
      add(row, 'hint', 'Das Ziel wird selbst weitergeleitet. Trage besser direkt das Endziel ein.');
  });
  return out;
}
