import { Routes } from '@angular/router';
import { requireLogin } from './core/auth';
import { ListPage } from './pages/list';
import { LoginPage } from './pages/login';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: '', component: ListPage, canActivate: [requireLogin] },
  { path: '**', redirectTo: '' },
];
