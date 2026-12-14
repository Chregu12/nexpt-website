import { Routes } from '@angular/router';
import { leaveGuard } from './unsaved';

export const ROUTES: Routes = [
  {
    path: '',
    title: 'Design · Nexpt Admin-Center',
    canDeactivate: [leaveGuard],
    loadComponent: () => import('./design-page').then((m) => m.DesignPage),
  },
  { path: '**', redirectTo: '' },
];
