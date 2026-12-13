import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Themen · Nexpt Admin-Center', data: { title: 'Themen' } }, { path: '**', component: Stub, data: { title: 'Themen' } }];
