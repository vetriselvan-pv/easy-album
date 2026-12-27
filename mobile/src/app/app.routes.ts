import type { Routes } from '@angular/router';
import { customerGuard, guestGuard, studioGuard } from './core/auth.guards';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'studio',
    canActivate: [studioGuard],
    loadComponent: () => import('./pages/studio/studio-tabs.page').then((m) => m.StudioTabsPage),
    children: [
      { path: '', redirectTo: 'events', pathMatch: 'full' },
      {
        path: 'events',
        loadComponent: () => import('./pages/studio/events.page').then((m) => m.EventsPage),
      },
      {
        path: 'clients',
        loadComponent: () => import('./pages/studio/clients.page').then((m) => m.ClientsPage),
      },
      {
        path: 'galleries',
        loadComponent: () => import('./pages/studio/galleries.page').then((m) => m.GalleriesPage),
      },
      {
        path: 'payments',
        loadComponent: () => import('./pages/studio/payments.page').then((m) => m.PaymentsPage),
      },
      {
        path: 'more',
        loadComponent: () => import('./pages/studio/more.page').then((m) => m.MorePage),
      },
    ],
  },
  {
    path: 'customer',
    canActivate: [customerGuard],
    loadComponent: () =>
      import('./pages/customer/customer-tabs.page').then((m) => m.CustomerTabsPage),
    children: [
      { path: '', redirectTo: 'events', pathMatch: 'full' },
      {
        path: 'events',
        loadComponent: () =>
          import('./pages/customer/customer-events.page').then((m) => m.CustomerEventsPage),
      },
      {
        path: 'events/:eventId/photos',
        loadComponent: () =>
          import('./pages/customer/customer-gallery.page').then((m) => m.CustomerGalleryPage),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./pages/customer/customer-contact.page').then((m) => m.CustomerContactPage),
      },
    ],
  },
  { path: '**', redirectTo: 'login' },
];
