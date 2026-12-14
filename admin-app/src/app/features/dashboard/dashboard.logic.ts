import { Content } from '../../core/models';

export interface Hint {
  level: 'warn' | 'info';
  text: string;
  link?: string;
  linkLabel?: string;
}

export interface DashData {
  posts: Pick<Content, 'status' | 'title'>[];
  mailConfigured: boolean | null; // null = Einstellungen nicht lesbar
  themeMessages: number;
  failedChecks: string[];
  slowChecks: string[];
}

/** Handlungsempfehlungen, nur aus echten Daten abgeleitet. */
export function buildHints(d: DashData): Hint[] {
  const out: Hint[] = [];
  const published = d.posts.filter((p) => p.status === 'published').length;
  const drafts = d.posts.filter((p) => p.status === 'draft').length;
  if (d.failedChecks.length)
    out.push({
      level: 'warn',
      text: `Nicht erreichbar: ${d.failedChecks.join(', ')}. Prüfe den Server und die Nginx-Konfiguration.`,
      link: '/tools',
      linkLabel: 'Systemstatus öffnen',
    });
  if (d.slowChecks.length)
    out.push({
      level: 'info',
      text: `Langsame Antwort (über 1,5 s): ${d.slowChecks.join(', ')}.`,
      link: '/tools',
      linkLabel: 'Systemstatus öffnen',
    });
  if (!published)
    out.push({
      level: 'warn',
      text: 'Du hast noch keinen Beitrag veröffentlicht. Der Blog ist für Besucher leer.',
      link: '/posts/new',
      linkLabel: 'Beitrag schreiben',
    });
  else if (drafts)
    out.push({
      level: 'info',
      text: `${drafts} ${drafts === 1 ? 'Entwurf wartet' : 'Entwürfe warten'} auf die Veröffentlichung.`,
      link: '/posts',
      linkLabel: 'Beiträge ansehen',
    });
  if (d.mailConfigured === false)
    out.push({
      level: 'warn',
      text: 'Der Mailversand ist nicht eingerichtet. Einladungen für neue Benutzer und Passwort-Mails werden nicht zugestellt. Lege zuerst Zugangsdaten für einen Mailanbieter an.',
      link: '/settings',
      linkLabel: 'Einstellungen öffnen',
    });
  if (d.themeMessages)
    out.push({
      level: 'warn',
      text: `Das aktive Theme meldet ${d.themeMessages} Warnung${d.themeMessages === 1 ? '' : 'en'} oder Fehler. Prüfe die Details im Systemstatus.`,
      link: '/tools',
      linkLabel: 'Systemstatus öffnen',
    });
  return out;
}

export type Light = 'ok' | 'warn' | 'bad';
export const lightFor = (status: number, ms: number): Light =>
  status < 200 || status >= 300 ? 'bad' : ms > 1500 ? 'warn' : 'ok';
