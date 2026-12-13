import { Routes } from '@angular/router';
import { leaveGuard } from '../design/unsaved';

const page = () => import('./settings-page').then((m) => m.SettingsPage);

export const ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'allgemein' },
  {
    path: ':tab',
    title: 'Einstellungen · Nexpt Admin-Center',
    canDeactivate: [leaveGuard],
    runGuardsAndResolvers: 'paramsChange',
    loadComponent: page,
  },
];
