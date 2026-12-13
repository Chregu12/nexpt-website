import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Seiten · Nexpt Admin-Center', data: { title: 'Seiten' } }, { path: '**', component: Stub, data: { title: 'Seiten' } }];
