import { Routes } from '@angular/router';
import { CustomerLayout } from './customer-layout/customer-layout';

export const CUSTOMER_ROUTES: Routes = [
  {
    path: '',
    component: CustomerLayout,
    children: [
      { path: '', redirectTo: 'events', pathMatch: 'full' },
      {
        path: 'events',
        loadComponent: () =>
          import('./customer-events/customer-events').then(
            (m) => m.CustomerEvents,
          ),
      },
      {
        path: 'events/:eventId/photos',
        loadComponent: () =>
          import('./customer-event-gallery/customer-event-gallery').then(
            (m) => m.CustomerEventGallery,
          ),
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('../dashboard/contact/contact').then((m) => m.Contact),
      },
    ],
  },
];
