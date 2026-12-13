import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Integrationen · Nexpt Admin-Center', data: { title: 'Integrationen' } }, { path: '**', component: Stub, data: { title: 'Integrationen' } }];
