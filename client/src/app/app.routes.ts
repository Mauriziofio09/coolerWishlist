import { Routes } from '@angular/router';
import { requireLogin } from './core/auth';
import { ClipPage } from './pages/clip';
import { ItemPage } from './pages/item';
import { ListPage } from './pages/list';
import { LoginPage } from './pages/login';
import { NotificationsPage } from './pages/notifications';
import { SettingsPage } from './pages/settings';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: '', component: ListPage, canActivate: [requireLogin] },
  { path: 'items/:id', component: ItemPage, canActivate: [requireLogin] },
  { path: 'clip', component: ClipPage, canActivate: [requireLogin] },
  { path: 'notifications', component: NotificationsPage, canActivate: [requireLogin] },
  { path: 'settings', component: SettingsPage, canActivate: [requireLogin] },
  { path: '**', redirectTo: '' },
];
