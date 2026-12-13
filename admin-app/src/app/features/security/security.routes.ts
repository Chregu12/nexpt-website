import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Sicherheit · Nexpt Admin-Center', data: { title: 'Sicherheit' } }, { path: '**', component: Stub, data: { title: 'Sicherheit' } }];
