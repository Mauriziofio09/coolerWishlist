import { Routes } from '@angular/router';
import { requireLogin } from './core/auth';
import { ItemPage } from './pages/item';
import { ListPage } from './pages/list';
import { LoginPage } from './pages/login';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: '', component: ListPage, canActivate: [requireLogin] },
  { path: 'items/:id', component: ItemPage, canActivate: [requireLogin] },
  { path: '**', redirectTo: '' },
];
