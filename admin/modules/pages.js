import { renderList, renderEdit } from '../core/content.js';
export default {
  id: 'pages', title: 'Seiten', icon: 'pages', order: 40,
  menu: [{ label: 'Alle Seiten', route: 'pages' }, { label: 'Erstellen', route: 'pages/new' }],
  routes: {
    'pages': (c) => renderList(c, 'pages'),
    'pages/new': (c) => renderEdit(c, 'pages'),
    'pages/edit/:id': (c) => renderEdit(c, 'pages'),
  },
};
