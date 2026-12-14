import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    title: 'Mediathek · Nexpt Admin-Center',
    data: { title: 'Mediathek' },
    loadComponent: () => import('./media-library').then((m) => m.MediaLibrary),
  },
  {
    path: 'unused',
    title: 'Ungenutzte Bilder · Nexpt Admin-Center',
    data: { title: 'Ungenutzte Bilder', unused: true },
    loadComponent: () => import('./media-library').then((m) => m.MediaLibrary),
  },
  {
    path: 'alt-texte',
    title: 'Alt-Texte · Nexpt Admin-Center',
    data: { title: 'Alt-Texte' },
    loadComponent: () => import('./media-alt-table').then((m) => m.MediaAltTable),
  },
  { path: '**', redirectTo: '' },
];
