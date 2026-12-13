import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./status').then((m) => m.Status),
    title: 'Systemstatus · Nexpt Admin-Center',
  },
  {
    path: 'activity',
    loadComponent: () => import('./activity').then((m) => m.Activity),
    title: 'Aktivität · Nexpt Admin-Center',
  },
  {
    path: 'export',
    loadComponent: () => import('./export').then((m) => m.Export),
    title: 'Export · Nexpt Admin-Center',
  },
  { path: '**', redirectTo: '' },
];
