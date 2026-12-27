import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  ActivatedRouteSnapshot,
  PartialMatchRouteSnapshot,
  Route,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { AuthService } from '../services/auth.service';
import {
  authGuard,
  customerCanMatch,
  customerGuard,
  guestGuard,
  photographerCanMatch,
  photographerGuard,
  superAdminGuard,
} from './auth.guards';

function fakeJwt(payload: object): string {
  const encode = (obj: object) =>
    btoa(JSON.stringify(obj)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`;
}

describe('auth guards', () => {
  let authService: AuthService;
  let router: Router;
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;
  const matchRoute = {} as Route;
  const partialSnapshot = {} as PartialMatchRouteSnapshot;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideRouter([])],
    });
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('redirects unauthenticated users to /login', async () => {
    const res1 = await TestBed.runInInjectionContext(() => authGuard(route, state));
    const res2 = await TestBed.runInInjectionContext(() => photographerCanMatch(matchRoute, [], partialSnapshot));
    const res3 = await TestBed.runInInjectionContext(() => customerCanMatch(matchRoute, [], partialSnapshot));

    expect(router.serializeUrl(res1 as UrlTree)).toBe('/login');
    expect(router.serializeUrl(res2 as UrlTree)).toBe('/login');
    expect(router.serializeUrl(res3 as UrlTree)).toBe('/login');
  });

  it('allows photographer on /dashboard and blocks them from /customer', async () => {
    authService.setToken(fakeJwt({ userId: 'u1', role: 'photographer' }));

    expect(await TestBed.runInInjectionContext(() => photographerGuard(route, state))).toBe(true);
    expect(await TestBed.runInInjectionContext(() => photographerCanMatch(matchRoute, [], partialSnapshot))).toBe(true);

    const customerRes = await TestBed.runInInjectionContext(() => customerGuard(route, state));
    expect(router.serializeUrl(customerRes as UrlTree)).toBe('/dashboard');

    const guestRes = await TestBed.runInInjectionContext(() => guestGuard(route, state));
    expect(router.serializeUrl(guestRes as UrlTree)).toBe('/dashboard');
  });

  it('allows customer on /customer and blocks them from /dashboard', async () => {
    authService.setToken(fakeJwt({ userId: 'u2', role: 'customer' }));

    expect(await TestBed.runInInjectionContext(() => customerGuard(route, state))).toBe(true);
    expect(await TestBed.runInInjectionContext(() => customerCanMatch(matchRoute, [], partialSnapshot))).toBe(true);

    const photographerRes = await TestBed.runInInjectionContext(() => photographerGuard(route, state));
    expect(router.serializeUrl(photographerRes as UrlTree)).toBe('/customer/events');

    const guestRes = await TestBed.runInInjectionContext(() => guestGuard(route, state));
    expect(router.serializeUrl(guestRes as UrlTree)).toBe('/customer/events');
  });

  it('allows super_admin on all screens and blocks others from superAdminGuard', async () => {
    authService.setToken(fakeJwt({ userId: 'p1', role: 'photographer' }));
    const pgAdminRes = await TestBed.runInInjectionContext(() => superAdminGuard(route, state));
    expect(router.serializeUrl(pgAdminRes as UrlTree)).toBe('/dashboard');

    authService.setToken(fakeJwt({ userId: 'c1', role: 'customer' }));
    const custAdminRes = await TestBed.runInInjectionContext(() => superAdminGuard(route, state));
    expect(router.serializeUrl(custAdminRes as UrlTree)).toBe('/customer/events');

    authService.setToken(fakeJwt({ userId: 'sa1', role: 'super_admin' }));
    expect(await TestBed.runInInjectionContext(() => superAdminGuard(route, state))).toBe(true);
    expect(await TestBed.runInInjectionContext(() => photographerGuard(route, state))).toBe(true);
    expect(await TestBed.runInInjectionContext(() => customerGuard(route, state))).toBe(true);
  });

  it('clears expired JWT tokens so guestGuard allows /login and authGuard redirects to /login', async () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 60;
    authService.setToken(fakeJwt({ userId: 'u1', role: 'photographer', exp: expiredExp }));

    expect(await TestBed.runInInjectionContext(() => guestGuard(route, state))).toBe(true);
    expect(authService.getToken()).toBeNull();

    authService.setToken(fakeJwt({ userId: 'u1', role: 'photographer', exp: expiredExp }));
    const authRes = await TestBed.runInInjectionContext(() => authGuard(route, state));
    expect(router.serializeUrl(authRes as UrlTree)).toBe('/login');
    expect(authService.getToken()).toBeNull();
  });

  it('redirects unexpired JWT tokens away from /login via guestGuard', async () => {
    const validExp = Math.floor(Date.now() / 1000) + 3600;
    authService.setToken(fakeJwt({ userId: 'u1', role: 'photographer', exp: validExp }));

    const guestRes = await TestBed.runInInjectionContext(() => guestGuard(route, state));
    expect(router.serializeUrl(guestRes as UrlTree)).toBe('/dashboard');
    expect(await TestBed.runInInjectionContext(() => authGuard(route, state))).toBe(true);
  });
});
