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
    localStorage.clear();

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
    localStorage.clear();
  });

  it('renders left sidebar links for events, payments, clients, gallery, settings, and contact', () => {
    const links = Array.from(
      fixture.nativeElement.querySelectorAll('nav a .ea-nav-label') as NodeListOf<HTMLSpanElement>,
    ).map((el) => el.textContent?.trim());

    expect(links).toEqual(['Events', 'Payments', 'Clients', 'Gallery', 'Settings', 'Contact']);
    const footerText = fixture.nativeElement.querySelector('footer')?.textContent ?? '';
    expect(footerText).toContain('All rights reserved');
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
