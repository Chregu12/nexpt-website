import { Routes } from '@angular/router';
import seo from './content/seo.json';

export const routes: Routes = [
  { path: 'work', redirectTo: 'home', pathMatch: 'full' },
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'home',
    loadComponent: () => import('./pages/work').then((m) => m.WorkPage),
    data: { seo: seo['work'] },
  },
  {
    path: 'work/hr',
    loadComponent: () => import('./pages/hr').then((m) => m.HrPage),
    data: { seo: seo['hr'] },
  },
  {
    path: 'work/outline',
    loadComponent: () => import('./pages/outline').then((m) => m.OutlinePage),
    data: { seo: seo['outline'] },
  },
  {
    path: 'work/integration',
    loadComponent: () => import('./pages/integration').then((m) => m.IntegrationPage),
    data: { seo: seo['integration'] },
  },
  {
    path: 'work/funktionen',
    loadComponent: () => import('./pages/funktionen').then((m) => m.FunktionenPage),
    data: { seo: seo['funktionen'] },
  },
  {
    path: 'work/einsatzbereiche',
    loadComponent: () => import('./pages/einsatzbereiche').then((m) => m.EinsatzbereichePage),
    data: { seo: seo['einsatzbereiche'] },
  },
  {
    path: 'work/faq',
    loadComponent: () => import('./pages/faq').then((m) => m.FaqPage),
    data: { seo: seo['faq'] },
  },
  {
    path: 'work/wer-wir-sind',
    loadComponent: () => import('./pages/wer-wir-sind').then((m) => m.WerWirSindPage),
    data: { seo: seo['wer-wir-sind'] },
  },
  {
    path: 'work/kontakt',
    loadComponent: () => import('./pages/kontakt').then((m) => m.KontaktPage),
    data: { seo: seo['kontakt'] },
  },
  {
    path: 'work/kontakt/danke',
    loadComponent: () => import('./pages/kontakt-danke').then((m) => m.KontaktDankePage),
    data: { seo: seo['kontakt-danke'] },
  },
  {
    path: 'work/arbeitsweise',
    loadComponent: () => import('./pages/arbeitsweise').then((m) => m.ArbeitsweisePage),
    data: { seo: seo.arbeitsweise },
  },
  {
    path: 'work/entwicklung',
    loadComponent: () => import('./pages/entwicklung').then((m) => m.EntwicklungPage),
    data: { seo: seo.entwicklung },
  },
  { path: '**', loadComponent: () => import('./pages/not-found').then((m) => m.NotFoundPage) },
];
