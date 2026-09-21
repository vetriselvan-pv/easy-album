import { Routes } from '@angular/router';
import { Login } from './features/auth/login/login';
import { GalleryList } from './features/dashboard/gallery-list/gallery-list';
import { GalleryCreate } from './features/dashboard/gallery-create/gallery-create';
import { PhotoUpload } from './features/dashboard/photo-upload/photo-upload';
import { ClientPortal } from './features/client-portal/client-portal/client-portal';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: 'login', component: Login },
  { path: 'dashboard', component: GalleryList },
  { path: 'dashboard/create', component: GalleryCreate },
  { path: 'dashboard/upload/:galleryId', component: PhotoUpload },
  { path: 'client/:token', component: ClientPortal },
  { path: '**', redirectTo: 'login' }
];
