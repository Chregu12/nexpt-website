import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Medien · Nexpt Admin-Center', data: { title: 'Medien' } }, { path: '**', component: Stub, data: { title: 'Medien' } }];
