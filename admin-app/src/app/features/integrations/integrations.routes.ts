import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    title: 'Integrationen · Nexpt Admin-Center',
    loadComponent: () => import('./integrations-page').then((m) => m.IntegrationsPage),
  },
  { path: '**', redirectTo: '' },
];
