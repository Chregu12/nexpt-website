import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Design · Nexpt Admin-Center', data: { title: 'Design' } }, { path: '**', component: Stub, data: { title: 'Design' } }];
