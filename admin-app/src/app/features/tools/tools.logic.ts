export interface Check {
  path: string;
  label: string;
}

export const CHECKS: Check[] = [
  { path: '/home', label: 'Startseite' },
  { path: '/work/hr/', label: 'Nexpt HR' },
  { path: '/work/outline/', label: 'Outline' },
  { path: '/work/kontakt/', label: 'Kontakt' },
  { path: '/blog/', label: 'Blog' },
  { path: '/blog/rss/', label: 'RSS-Feed' },
  { path: '/sitemap.xml', label: 'Sitemap' },
  { path: '/sitemap-pages.xml', label: 'Sitemap der Seiten' },
  { path: '/favicon.ico', label: 'Favicon' },
  { path: '/apple-touch-icon.png', label: 'Apple-Icon' },
  { path: '/llms.txt', label: 'llms.txt' },
];

export interface ThemeInfo {
  name: string;
  active: boolean;
  version?: string;
  messages: { level: 'error' | 'warning'; text: string }[];
}

interface ThemeMessage {
  rule?: string;
  details?: string;
  fatal?: boolean;
}
interface RawTheme {
  name: string;
  active?: boolean;
  package?: { version?: string };
  warnings?: ThemeMessage[];
  errors?: ThemeMessage[];
}

const msg = (level: 'error' | 'warning') => (m: ThemeMessage) => ({
  level,
  text:
    [m.rule, m.details]
      .filter(Boolean)
      .join(': ')
      .replace(/<[^>]+>/g, '') || 'Unbekannte Meldung',
});

/** Macht aus der Antwort von GET /themes/ eine einfache Liste. Die API liefert Meldungen nur, wenn Ghost sie kennt. */
export function parseThemes(data: unknown): ThemeInfo[] {
  const list = (data as { themes?: RawTheme[] } | null)?.themes ?? [];
  return list.map((t) => ({
    name: t.name,
    active: !!t.active,
    version: t.package?.version,
    messages: [...(t.errors ?? []).map(msg('error')), ...(t.warnings ?? []).map(msg('warning'))],
  }));
}

export interface ActionRow {
  id: string;
  event: string;
  type: string;
  name: string;
  actor: string;
  at: string;
}

const EVENTS: Record<string, string> = {
  added: 'erstellt',
  edited: 'geändert',
  deleted: 'gelöscht',
};
const TYPES: Record<string, string> = {
  post: 'Beitrag',
  page: 'Seite',
  tag: 'Thema',
  user: 'Benutzer',
  setting: 'Einstellung',
  integration: 'Integration',
  api_key: 'API-Schlüssel',
  webhook: 'Webhook',
  theme: 'Theme',
  image: 'Bild',
  label: 'Label',
  offer: 'Angebot',
  product: 'Produkt',
  member: 'Mitglied',
  snippet: 'Snippet',
};

export function parseActions(data: unknown): ActionRow[] {
  const list = (data as { actions?: Record<string, any>[] } | null)?.actions ?? [];
  return list.map((a) => {
    let ctx: Record<string, unknown> = {};
    try {
      ctx = typeof a['context'] === 'string' ? JSON.parse(a['context']) : (a['context'] ?? {});
    } catch {
      /* ignorieren */
    }
    const type = String(a['resource_type'] ?? '');
    return {
      id: String(a['id']),
      event: EVENTS[String(a['event'])] ?? String(a['event'] ?? ''),
      type: TYPES[type] ?? type,
      name: String(ctx['primary_name'] ?? ''),
      actor: String(a['actor']?.name ?? ''),
      at: String(a['created_at'] ?? ''),
    };
  });
}

export const exportFileName = (d = new Date()) =>
  `nexpt-export-${d.toISOString().slice(0, 10)}.json`;
