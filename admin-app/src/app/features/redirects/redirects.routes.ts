import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./redirects').then((m) => m.Redirects),
    title: 'Weiterleitungen · Nexpt Admin-Center',
  },
  { path: '**', redirectTo: '' },
];
