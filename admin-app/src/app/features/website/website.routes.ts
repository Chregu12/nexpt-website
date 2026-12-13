import { Routes } from '@angular/router';

const load = () => import('./website').then((m) => m.Website);

export const ROUTES: Routes = [
  {
    path: '',
    loadComponent: load,
    title: 'Seitenübersicht · Nexpt Admin-Center',
    data: { view: 'overview' },
  },
  {
    path: 'seo',
    loadComponent: load,
    title: 'SEO-Check · Nexpt Admin-Center',
    data: { view: 'seo' },
  },
  { path: '**', redirectTo: '' },
];
