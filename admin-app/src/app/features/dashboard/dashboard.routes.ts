import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Dashboard · Nexpt Admin-Center', data: { title: 'Dashboard' } }, { path: '**', component: Stub, data: { title: 'Dashboard' } }];
