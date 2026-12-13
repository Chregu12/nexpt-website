import { Author } from '../../core/models';

export interface RoleInfo {
  name: string;
  text: string;
}

/** Erklärung der Ghost-Rollen in einfachen Worten. */
export const ROLE_INFO: RoleInfo[] = [
  {
    name: 'Owner',
    text: 'Besitzt die Website. Darf alles, auch Einstellungen und Abrechnung. Es gibt genau einen Owner, die Rolle lässt sich hier nicht ändern.',
  },
  {
    name: 'Administrator',
    text: 'Darf fast alles: Benutzer verwalten, Design, Einstellungen und alle Inhalte. Nicht möglich: den Owner ändern.',
  },
  {
    name: 'Editor',
    text: 'Verwaltet alle Beiträge und Seiten, auch die von anderen. Darf Autoren einladen, aber keine Einstellungen ändern.',
  },
  {
    name: 'Author',
    text: 'Schreibt und veröffentlicht eigene Beiträge. Fremde Inhalte kann er nicht bearbeiten.',
  },
  {
    name: 'Contributor',
    text: 'Schreibt eigene Entwürfe. Veröffentlichen muss jemand mit höherer Rolle.',
  },
];

/** Rollen, die man vergeben darf (kein Owner, keine Integrationsrollen). */
export const ASSIGNABLE_ROLES = ['Administrator', 'Editor', 'Author', 'Contributor'];

export function roleOf(u: Pick<Author, 'roles'>): string {
  return u.roles?.[0]?.name ?? '';
}
export function isOwner(u: Pick<Author, 'roles'>): boolean {
  return roleOf(u) === 'Owner';
}

export function isValidEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

export interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

/** Grobe Stärke: Länge und Vielfalt der Zeichen. Nur ein Hinweis, Ghost prüft selbst nochmals. */
export function passwordStrength(pw: string): Strength {
  if (!pw) return { score: 0, label: '' };
  let s = 0;
  if (pw.length >= 10) s++;
  if (pw.length >= 14) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  if (pw.length < 10) s = Math.min(s, 1);
  const score = s as Strength['score'];
  return { score, label: ['Zu schwach', 'Schwach', 'Mittel', 'Gut', 'Sehr gut'][score] };
}

/** Liefert eine Liste von Problemen. Leer heisst: kann gesendet werden. */
export function passwordProblems(oldPw: string, newPw: string, repeat: string): string[] {
  const p: string[] = [];
  if (!oldPw) p.push('Gib dein aktuelles Passwort ein.');
  if (newPw.length < 10) p.push('Das neue Passwort braucht mindestens 10 Zeichen.');
  if (newPw && newPw === oldPw) p.push('Das neue Passwort muss sich vom alten unterscheiden.');
  if (newPw !== repeat) p.push('Die beiden neuen Passwörter stimmen nicht überein.');
  return p;
}

export function normalizeWebsite(v: string): string {
  const t = v.trim();
  return t && !/^https?:\/\//i.test(t) ? 'https://' + t : t;
}
