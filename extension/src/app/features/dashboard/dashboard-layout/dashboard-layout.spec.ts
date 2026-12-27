import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DashboardLayout } from './dashboard-layout';

describe('DashboardLayout', () => {
  let component: DashboardLayout;
  let fixture: ComponentFixture<DashboardLayout>;
  let authService: AuthService;
  let router: Router;

  beforeEach(async () => {
    sessionStorage.clear();

    await TestBed.configureTestingModule({
      imports: [DashboardLayout],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();

    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    authService.setToken('photographer-jwt');
    fixture = TestBed.createComponent(DashboardLayout);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    sessionStorage.clear();
  });

  it('renders left sidebar links for events, payments, clients, gallery, settings, and contact', () => {
    const links = Array.from(
      fixture.nativeElement.querySelectorAll('nav a .ea-nav-label') as NodeListOf<HTMLSpanElement>,
    ).map((el) => el.textContent?.trim());

    expect(links).toEqual(['Events', 'Payments', 'Clients', 'Gallery', 'Settings', 'Contact']);
    const footerText = fixture.nativeElement.querySelector('footer')?.textContent ?? '';
    expect(footerText).toContain('All rights reserved');
  });

  it('adds super admin links for super_admin role and limits customer role to Gallery & Contact', () => {
    authService.currentUser.set({ id: 'u1', role: 'super_admin' });
    fixture.detectChanges();
    const adminLinks = Array.from(
      fixture.nativeElement.querySelectorAll('nav a .ea-nav-label') as NodeListOf<HTMLSpanElement>,
    ).map((el) => el.textContent?.trim());
    expect(adminLinks).toContain('Photographers');
    expect(adminLinks).toContain('Customer View');

    authService.currentUser.set({ id: 'u2', role: 'customer' });
    fixture.detectChanges();
    const customerLinks = Array.from(
      fixture.nativeElement.querySelectorAll('nav a .ea-nav-label') as NodeListOf<HTMLSpanElement>,
    ).map((el) => el.textContent?.trim());
    expect(customerLinks).toEqual(['Gallery', 'Contact']);
  });

  it('toggles mobile navigation drawer and logs out cleanly', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    expect(component.isMobileMenuOpen()).toBe(false);
    component.toggleMobileMenu();
    expect(component.isMobileMenuOpen()).toBe(true);

    component.logout();
    expect(component.isMobileMenuOpen()).toBe(false);
    expect(authService.getToken()).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith(['/login']);
  });
});
