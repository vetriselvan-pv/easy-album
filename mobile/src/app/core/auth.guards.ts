import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.hasValidSession()) {
    return true;
  }
  return router.createUrlTree(['/login']);
};

export const studioGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.hasValidSession()) {
    return router.createUrlTree(['/login']);
  }
  if (auth.user()?.role === 'customer') {
    return router.createUrlTree(['/my-galleries']);
  }
  return true;
};

export const superAdminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.hasValidSession()) {
    return router.createUrlTree(['/login']);
  }
  const role = auth.user()?.role;
  if (role === 'super_admin') {
    return true;
  }
  return router.createUrlTree([role === 'customer' ? '/my-galleries' : '/events']);
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (!auth.hasValidSession()) {
    return true;
  }
  const role = auth.user()?.role;
  return router.createUrlTree([role === 'customer' ? '/my-galleries' : '/events']);
};
