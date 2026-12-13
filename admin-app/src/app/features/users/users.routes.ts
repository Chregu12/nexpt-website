import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Benutzer · Nexpt Admin-Center', data: { title: 'Benutzer' } }, { path: '**', component: Stub, data: { title: 'Benutzer' } }];
