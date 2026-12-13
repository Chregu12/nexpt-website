import { Routes } from '@angular/router';
import { canLeaveEditor } from '../posts/content-editor';

const T = ' · Nexpt Admin-Center';
const list = () => import('./pages-list').then((m) => m.PagesList);
const editor = () => import('../posts/content-editor').then((m) => m.ContentEditor);

export const ROUTES: Routes = [
  { path: '', loadComponent: list, data: { type: 'pages' }, title: 'Seiten' + T },
  {
    path: 'new',
    loadComponent: editor,
    data: { type: 'pages' },
    canDeactivate: [canLeaveEditor],
    title: 'Neue Seite' + T,
  },
  {
    path: 'edit/:id',
    loadComponent: editor,
    data: { type: 'pages' },
    canDeactivate: [canLeaveEditor],
    title: 'Seite bearbeiten' + T,
  },
  { path: '**', redirectTo: '' },
];
