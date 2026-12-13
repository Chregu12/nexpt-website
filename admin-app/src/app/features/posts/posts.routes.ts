import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Beiträge · Nexpt Admin-Center', data: { title: 'Beiträge' } }, { path: '**', component: Stub, data: { title: 'Beiträge' } }];
