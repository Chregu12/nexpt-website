import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Website · Nexpt Admin-Center', data: { title: 'Website' } }, { path: '**', component: Stub, data: { title: 'Website' } }];
