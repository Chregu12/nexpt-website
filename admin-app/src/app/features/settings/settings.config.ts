export type FieldKind = 'text' | 'textarea' | 'select' | 'bool' | 'image' | 'password';
export interface Field {
  key: string;
  label: string;
  kind: FieldKind;
  hint?: string;
  options?: [string, string][];
  /** Feld nur zeigen, wenn dieser boolesche Schlüssel wahr ist. */
  showIf?: string;
}
export interface Tab {
  id: string;
  label: string;
  intro?: string;
  fields: Field[];
}

export const TABS: Tab[] = [
  {
    id: 'allgemein',
    label: 'Allgemein',
    fields: [
      { key: 'title', label: 'Titel der Website', kind: 'text' },
      {
        key: 'description',
        label: 'Beschreibung',
        kind: 'textarea',
        hint: 'Ein bis zwei Sätze. Erscheint auch in Suchmaschinen, wenn nichts anderes gesetzt ist.',
      },
      {
        key: 'locale',
        label: 'Sprache',
        kind: 'select',
        options: [
          ['de-CH', 'Deutsch (Schweiz)'],
          ['de', 'Deutsch'],
          ['en', 'English'],
          ['fr', 'Français'],
          ['it', 'Italiano'],
        ],
        hint: 'Bestimmt Texte, die das Theme automatisch erzeugt.',
      },
      { key: 'timezone', label: 'Zeitzone', kind: 'text', hint: 'Zum Beispiel Europe/Zurich.' },
    ],
  },
  {
    id: 'suche',
    label: 'Suche und Social',
    intro:
      'Diese Angaben nutzen Suchmaschinen und soziale Netzwerke, wenn jemand deine Website findet oder teilt. Leer lassen heisst: Titel und Beschreibung der Website.',
    fields: [
      {
        key: 'meta_title',
        label: 'Titel für Suchmaschinen',
        kind: 'text',
        hint: 'Empfohlen bis 60 Zeichen.',
      },
      {
        key: 'meta_description',
        label: 'Beschreibung für Suchmaschinen',
        kind: 'textarea',
        hint: 'Empfohlen bis 155 Zeichen.',
      },
      { key: 'og_title', label: 'Titel beim Teilen (Open Graph)', kind: 'text' },
      { key: 'og_description', label: 'Beschreibung beim Teilen (Open Graph)', kind: 'textarea' },
      {
        key: 'og_image',
        label: 'Bild beim Teilen (Open Graph)',
        kind: 'image',
        hint: 'Empfohlen 1200 × 630 Pixel.',
      },
      { key: 'twitter_title', label: 'Titel auf X (Twitter)', kind: 'text' },
      { key: 'twitter_description', label: 'Beschreibung auf X (Twitter)', kind: 'textarea' },
      { key: 'twitter_image', label: 'Bild auf X (Twitter)', kind: 'image' },
    ],
  },
  {
    id: 'zugriff',
    label: 'Zugriff',
    fields: [
      {
        key: 'is_private',
        label: 'Website mit Passwort schützen',
        kind: 'bool',
        hint: 'Besucher müssen ein Passwort eingeben. Suchmaschinen sehen die Seiten nicht.',
      },
      {
        key: 'password',
        label: 'Passwort für Besucher',
        kind: 'password',
        showIf: 'is_private',
        hint: 'Pflicht, solange der Schutz aktiv ist.',
      },
      {
        key: 'members_signup_access',
        label: 'Anmeldung für Mitglieder',
        kind: 'select',
        options: [
          ['all', 'Alle dürfen sich anmelden'],
          ['invite', 'Nur auf Einladung'],
          ['paid', 'Nur zahlende Mitglieder'],
          ['none', 'Niemand (Mitgliedschaft aus)'],
        ],
        hint: 'Auf nexpt.ch ist die Mitgliedschaft derzeit ausgeschaltet.',
      },
      {
        key: 'comments_enabled',
        label: 'Kommentare',
        kind: 'select',
        options: [
          ['off', 'Aus'],
          ['all', 'Für alle Mitglieder'],
          ['paid', 'Nur für zahlende Mitglieder'],
        ],
        hint: 'Kommentare setzen eingeschaltete Mitgliedschaft voraus.',
      },
      {
        key: 'default_content_visibility',
        label: 'Standard-Sichtbarkeit neuer Beiträge',
        kind: 'select',
        options: [
          ['public', 'Öffentlich'],
          ['members', 'Nur Mitglieder'],
          ['paid', 'Nur zahlende Mitglieder'],
        ],
      },
    ],
  },
  {
    id: 'email',
    label: 'E-Mail',
    intro:
      'Ghost verschickt Mails (Einladungen, Passwort-Reset, Newsletter) nur, wenn auf dem Server SMTP eingerichtet ist. Das ist bei nexpt.ch noch nicht der Fall. Die Adressen hier gelten als Absender, sobald Mail läuft.',
    fields: [
      { key: 'default_email_address', label: 'Absenderadresse', kind: 'text' },
      {
        key: 'support_email_address',
        label: 'Support-Adresse',
        kind: 'text',
        hint: 'Antworten und Rückfragen von Mitgliedern gehen hierhin.',
      },
    ],
  },
  {
    id: 'datenschutz',
    label: 'Datenschutz',
    fields: [
      {
        key: 'explore_ping',
        label: 'Website bei Ghost Explore melden',
        kind: 'bool',
        hint: 'Sendet Titel, Beschreibung und Adresse an das Ghost-Verzeichnis. Für eine Firmenwebsite meist unerwünscht.',
      },
      {
        key: 'web_analytics',
        label: 'Ghost-Webanalyse',
        kind: 'bool',
        hint: 'Eingebaute, cookiefreie Besucherstatistik. Braucht eine Analyse-Anbindung auf dem Server, sonst bleibt sie leer.',
      },
      {
        key: 'social_web',
        label: 'Social Web (ActivityPub)',
        kind: 'bool',
        hint: 'Macht die Website im Fediverse folgbar.',
      },
      {
        key: 'outbound_link_tagging',
        label: 'Ausgehende Links markieren',
        kind: 'bool',
        hint: 'Hängt an Links zu anderen Websites einen Ghost-Verweis (ref) an, damit Betreiber sehen, woher Besucher kamen.',
      },
    ],
  },
];

export function visibleFields(tab: Tab, available: ReadonlySet<string>): Field[] {
  return tab.fields.filter((f) => available.has(f.key));
}

/** Prüft die Werte eines Reiters. Gibt Fehlertexte zurück. */
export function tabProblems(tab: Tab, v: Record<string, unknown>): string[] {
  const p: string[] = [];
  const s = (k: string) => (typeof v[k] === 'string' ? (v[k] as string).trim() : '');
  if (tab.id === 'allgemein' && 'title' in v && !s('title'))
    p.push('Der Titel darf nicht leer sein.');
  if (tab.id === 'zugriff' && v['is_private'] === true && 'password' in v && !s('password'))
    p.push('Für den Passwortschutz brauchst du ein Passwort.');
  if (tab.id === 'email')
    for (const k of ['default_email_address', 'support_email_address'])
      if (k in v && s(k) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s(k)))
        p.push('Gib gültige E-Mail-Adressen ein.');
  return [...new Set(p)];
}

export function changedKeys(
  tab: Tab,
  now: Record<string, unknown>,
  saved: Record<string, unknown>,
): string[] {
  return tab.fields
    .map((f) => f.key)
    .filter((k) => k in now && JSON.stringify(now[k]) !== JSON.stringify(saved[k]));
}
