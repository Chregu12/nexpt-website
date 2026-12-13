import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    title: 'Sicherheit · Nexpt Admin-Center',
    data: { title: 'Sicherheit' },
    loadComponent: () => import('./security').then((m) => m.SecurityPage),
  },
  { path: '**', redirectTo: '' },
];
