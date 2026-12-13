import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Werkzeuge · Nexpt Admin-Center', data: { title: 'Werkzeuge' } }, { path: '**', component: Stub, data: { title: 'Werkzeuge' } }];
