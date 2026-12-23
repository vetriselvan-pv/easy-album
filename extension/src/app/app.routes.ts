import { Routes } from '@angular/router';
import {
  authGuard,
  customerCanMatch,
  customerGuard,
  guestGuard,
  photographerCanMatch,
  photographerGuard,
} from './core/guards/auth.guards';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login').then((m) => m.Login),
  },
  {
    path: 'dashboard',
    canMatch: [photographerCanMatch],
    canActivate: [authGuard, photographerGuard],
    loadChildren: () =>
      import('./features/dashboard/dashboard.routes').then(
        (m) => m.DASHBOARD_ROUTES,
      ),
  },
  {
    path: 'customer',
    canMatch: [customerCanMatch],
    canActivate: [authGuard, customerGuard],
    loadChildren: () =>
      import('./features/customer/customer.routes').then(
        (m) => m.CUSTOMER_ROUTES,
      ),
  },
  {
    path: 'join/:joinToken',
    loadComponent: () =>
      import('./features/auth/join-event/join-event').then((m) => m.JoinEvent),
  },
  {
    path: 'invite/:inviteToken',
    loadComponent: () =>
      import('./features/auth/accept-invite/accept-invite').then(
        (m) => m.AcceptInvite,
      ),
  },
  {
    path: 'client/:token',
    loadComponent: () =>
      import('./features/client-portal/client-portal/client-portal').then(
        (m) => m.ClientPortal,
      ),
  },
  { path: '**', redirectTo: 'login' },
];
