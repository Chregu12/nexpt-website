import { Routes } from '@angular/router';

const T = ' · Nexpt Admin-Center';

export const ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./website-overview').then((m) => m.WebsiteOverview),
    title: 'Seitenübersicht' + T,
  },
  {
    path: 'seite/:key',
    loadComponent: () => import('./website-detail').then((m) => m.WebsiteDetail),
    title: 'SEO bearbeiten' + T,
  },
  {
    path: 'seo',
    loadComponent: () => import('./website-check').then((m) => m.WebsiteCheck),
    title: 'SEO-Check' + T,
  },
  { path: '**', redirectTo: '' },
];
