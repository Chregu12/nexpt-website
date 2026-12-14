import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./tags-list').then((m) => m.TagsList),
    title: 'Themen · Nexpt Admin-Center',
  },
  { path: '**', redirectTo: '' },
];
