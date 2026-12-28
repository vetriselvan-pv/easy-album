import type { Routes } from '@angular/router';
import { authGuard, guestGuard, studioGuard, superAdminGuard } from './core/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'join/:token',
    data: { inviteMode: 'join' },
    loadComponent: () =>
      import('./pages/join-invite/join-invite.page').then((m) => m.JoinInvitePage),
  },
  {
    path: 'invite/:token',
    data: { inviteMode: 'invite' },
    loadComponent: () =>
      import('./pages/join-invite/join-invite.page').then((m) => m.JoinInvitePage),
  },
  {
    path: 'events',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/events/events.page').then((m) => m.EventsPage),
  },
  {
    path: 'payments',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/payments/payments.page').then((m) => m.PaymentsPage),
  },
  {
    path: 'clients',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/clients/clients.page').then((m) => m.ClientsPage),
  },
  {
    path: 'gallery',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/gallery/gallery.page').then((m) => m.GalleryPage),
  },
  {
    path: 'settings',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'admin/photographers',
    canActivate: [superAdminGuard],
    loadComponent: () =>
      import('./pages/photographers/photographers.page').then((m) => m.PhotographersPage),
  },
  {
    path: 'my-galleries',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/my-galleries/my-galleries.page').then((m) => m.MyGalleriesPage),
  },
  {
    path: 'my-galleries/:eventId',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/gallery-selection/gallery-selection.page').then(
        (m) => m.GallerySelectionPage,
      ),
  },
  {
    path: 'contact',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/contact/contact.page').then((m) => m.ContactPage),
  },
  {
    path: 'home',
    canActivate: [authGuard],
    loadComponent: () => import('./home/home.page').then((m) => m.HomePage),
  },
  {
    path: '',
    redirectTo: 'events',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'events',
  },
];
