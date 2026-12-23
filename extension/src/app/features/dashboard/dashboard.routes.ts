import { Routes } from '@angular/router';
import { superAdminGuard } from '../../core/guards/auth.guards';
import { DashboardLayout } from './dashboard-layout/dashboard-layout';

export const DASHBOARD_ROUTES: Routes = [
  {
    path: '',
    component: DashboardLayout,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./gallery-list/gallery-list').then((m) => m.GalleryList),
      },
      {
        path: 'create',
        loadComponent: () =>
          import('./gallery-create/gallery-create').then((m) => m.GalleryCreate),
      },
      {
        path: 'clients',
        loadComponent: () =>
          import('./client-master/client-master').then((m) => m.ClientMaster),
      },
      {
        path: 'events',
        loadComponent: () => import('./events/events').then((m) => m.Events),
      },
      {
        path: 'events/:eventId/photos',
        loadComponent: () =>
          import('./event-photos/event-photos').then((m) => m.EventPhotos),
      },
      {
        path: 'payments',
        loadComponent: () =>
          import('./payments/payments').then((m) => m.Payments),
      },
      {
        path: 'upload/:galleryId',
        loadComponent: () =>
          import('./photo-upload/photo-upload').then((m) => m.PhotoUpload),
      },
      {
        path: 'photographers',
        canActivate: [superAdminGuard],
        loadComponent: () =>
          import('./photographers/photographers').then((m) => m.Photographers),
      },
      {
        path: 'settings',
        loadComponent: () =>
          import('./settings/settings').then((m) => m.Settings),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./contact/contact').then((m) => m.Contact),
      },
    ],
  },
];
