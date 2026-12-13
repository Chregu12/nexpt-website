import { Routes } from '@angular/router';
import { Stub } from '../../shared/stub';

export const ROUTES: Routes = [{ path: '', component: Stub, title: 'Weiterleitungen · Nexpt Admin-Center', data: { title: 'Weiterleitungen' } }, { path: '**', component: Stub, data: { title: 'Weiterleitungen' } }];
