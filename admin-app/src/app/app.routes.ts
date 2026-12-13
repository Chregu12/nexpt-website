import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { FEATURES } from './core/features';
import { Login } from './layout/login';
import { Shell } from './layout/shell';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'Anmelden · Nexpt Admin-Center' },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      ...FEATURES.map((f) => ({ path: f.id, loadChildren: f.routes })),
      {
        path: '**',
        loadComponent: () => import('./shared/not-found').then((m) => m.NotFound),
        title: 'Nicht gefunden',
      },
    ],
  },
];
