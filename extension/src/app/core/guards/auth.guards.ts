import { inject } from '@angular/core';
import { CanActivateFn, CanMatchFn, Router, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { UserRole } from '../model/auth.model';

async function checkRoles(allowedRoles: UserRole[]): Promise<boolean | UrlTree> {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.ensureSessionLoaded();
  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }

  const role = auth.userRole();
  if (!role || !allowedRoles.includes(role)) {
    return router.createUrlTree([auth.getHomeRoute()]);
  }

  return true;
}

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.ensureSessionLoaded();
  return auth.isLoggedIn() ? true : router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.ensureSessionLoaded();
  return auth.isLoggedIn() ? router.createUrlTree([auth.getHomeRoute()]) : true;
};

export const photographerGuard: CanActivateFn = () => checkRoles(['photographer', 'super_admin']);
export const photographerCanMatch: CanMatchFn = () => checkRoles(['photographer', 'super_admin']);

export const customerGuard: CanActivateFn = () => checkRoles(['customer', 'super_admin']);
export const customerCanMatch: CanMatchFn = () => checkRoles(['customer', 'super_admin']);

export const superAdminGuard: CanActivateFn = () => checkRoles(['super_admin']);
