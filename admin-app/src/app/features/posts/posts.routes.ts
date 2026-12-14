import { Routes } from '@angular/router';
import { canLeaveEditor } from './content-editor';

const T = ' · Nexpt Admin-Center';
const list = () => import('./content-list').then((m) => m.ContentList);
const editor = () => import('./content-editor').then((m) => m.ContentEditor);

export const ROUTES: Routes = [
  { path: '', loadComponent: list, data: { type: 'posts' }, title: 'Beiträge' + T },
  {
    path: 'new',
    loadComponent: editor,
    data: { type: 'posts' },
    canDeactivate: [canLeaveEditor],
    title: 'Neuer Beitrag' + T,
  },
  {
    path: 'edit/:id',
    loadComponent: editor,
    data: { type: 'posts' },
    canDeactivate: [canLeaveEditor],
    title: 'Beitrag bearbeiten' + T,
  },
  { path: '**', redirectTo: '' },
];
