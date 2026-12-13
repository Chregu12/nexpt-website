import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Einstellungen · Nexpt Admin-Center', data: { title: 'Einstellungen' } }, { path: '**', component: Stub, data: { title: 'Einstellungen' } }];
