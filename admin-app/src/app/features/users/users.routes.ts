import { Routes } from '@angular/router';

export const ROUTES: Routes = [
  {
    path: '',
    title: 'Benutzer · Nexpt Admin-Center',
    loadComponent: () => import('./users-list').then((m) => m.UsersList),
  },
  {
    path: 'me',
    title: 'Mein Profil · Nexpt Admin-Center',
    loadComponent: () => import('./user-edit').then((m) => m.UserEdit),
    data: { me: true },
  },
  {
    path: ':id',
    title: 'Benutzer bearbeiten · Nexpt Admin-Center',
    loadComponent: () => import('./user-edit').then((m) => m.UserEdit),
  },
  { path: '**', redirectTo: '' },
];
