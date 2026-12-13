import { Routes } from '@angular/router';

/**
 * Register aller Module des Admin-Centers. Das Menü und die Routen entstehen daraus.
 * Ein Modul hinzufügen: Ordner unter features/ anlegen (Routen als `ROUTES` exportieren) und hier eintragen.
 * Ein Modul entfernen: Eintrag löschen.
 */
export interface AdminFeature {
  id: string; // erster URL-Abschnitt: #/<id>/…
  title: string;
  icon: string; // Name aus shared/icon.ts
  order: number;
  hidden?: boolean; // kein eigener Menüpunkt (Seiten erreichbar über Untermenüs anderer Module)
  menu?: { label: string; path: string }[]; // Pfade relativ zu <id>; '' = Startseite des Moduls
  routes: () => Promise<Routes>;
}

export const FEATURES: AdminFeature[] = (
  [
    {
      id: 'dashboard',
      title: 'Dashboard',
      icon: 'dashboard',
      order: 10,
      routes: () => import('../features/dashboard/dashboard.routes').then((m) => m.ROUTES),
    },
    {
      id: 'posts',
      title: 'Beiträge',
      icon: 'posts',
      order: 20,
      menu: [
        { label: 'Alle Beiträge', path: '' },
        { label: 'Erstellen', path: 'new' },
      ],
      routes: () => import('../features/posts/posts.routes').then((m) => m.ROUTES),
    },
    {
      id: 'tags',
      title: 'Themen',
      icon: 'tags',
      order: 21,
      hidden: true,
      routes: () => import('../features/tags/tags.routes').then((m) => m.ROUTES),
    },
    {
      id: 'media',
      title: 'Medien',
      icon: 'media',
      order: 30,
      menu: [
        { label: 'Mediathek', path: '' },
        { label: 'Alt-Texte', path: 'alt-texte' },
        { label: 'Ungenutzte Bilder', path: 'unused' },
      ],
      routes: () => import('../features/media/media.routes').then((m) => m.ROUTES),
    },
    {
      id: 'pages',
      title: 'Seiten',
      icon: 'pages',
      order: 40,
      menu: [
        { label: 'Alle Seiten', path: '' },
        { label: 'Erstellen', path: 'new' },
      ],
      routes: () => import('../features/pages/pages.routes').then((m) => m.ROUTES),
    },
    {
      id: 'website',
      title: 'Website',
      icon: 'globe',
      order: 45,
      menu: [
        { label: 'Seitenübersicht', path: '' },
        { label: 'SEO-Check', path: 'seo' },
      ],
      routes: () => import('../features/website/website.routes').then((m) => m.ROUTES),
    },
    {
      id: 'redirects',
      title: 'Weiterleitungen',
      icon: 'redirect',
      order: 46,
      routes: () => import('../features/redirects/redirects.routes').then((m) => m.ROUTES),
    },
    {
      id: 'design',
      title: 'Design',
      icon: 'design',
      order: 50,
      routes: () => import('../features/design/design.routes').then((m) => m.ROUTES),
    },
    {
      id: 'users',
      title: 'Benutzer',
      icon: 'users',
      order: 60,
      menu: [
        { label: 'Alle Benutzer', path: '' },
        { label: 'Mein Profil', path: 'me' },
      ],
      routes: () => import('../features/users/users.routes').then((m) => m.ROUTES),
    },
    {
      id: 'integrations',
      title: 'Integrationen',
      icon: 'plug',
      order: 70,
      routes: () => import('../features/integrations/integrations.routes').then((m) => m.ROUTES),
    },
    {
      id: 'tools',
      title: 'Werkzeuge',
      icon: 'tools',
      order: 80,
      menu: [
        { label: 'Systemstatus', path: '' },
        { label: 'Aktivität', path: 'activity' },
        { label: 'Export', path: 'export' },
      ],
      routes: () => import('../features/tools/tools.routes').then((m) => m.ROUTES),
    },
    {
      id: 'settings',
      title: 'Einstellungen',
      icon: 'settings',
      order: 90,
      routes: () => import('../features/settings/settings.routes').then((m) => m.ROUTES),
    },
    {
      id: 'security',
      title: 'Sicherheit',
      icon: 'shield',
      order: 95,
      routes: () => import('../features/security/security.routes').then((m) => m.ROUTES),
    },
  ] as AdminFeature[]
).sort((a, b) => a.order - b.order);
