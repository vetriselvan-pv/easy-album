import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationBell } from '../../../shared/notification-bell/notification-bell';

@Component({
  selector: 'app-dashboard-layout',
  imports: [CommonModule, RouterModule, NotificationBell],
  templateUrl: './dashboard-layout.html',
  styleUrl: './dashboard-layout.scss',
})
export class DashboardLayout implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private routerSub?: Subscription;

  readonly currentUser = this.authService.currentUser;
  readonly isSuperAdmin = () => this.authService.isSuperAdmin();
  readonly isMobileMenuOpen = signal(false);
  readonly isSidebarCollapsed = signal(false);
  readonly activeUrl = signal(this.router.url.split('?')[0]);
  readonly currentYear = new Date().getFullYear();

  readonly pageTitle = computed(() => {
    const url = this.activeUrl();
    if (url.startsWith('/dashboard/events')) return 'Events';
    if (url.startsWith('/dashboard/payments')) return 'Payments';
    if (url.startsWith('/dashboard/clients')) return 'Clients';
    if (url.startsWith('/dashboard/photographers')) return 'Photographers';
    if (url.startsWith('/dashboard/settings')) return 'Settings';
    if (url.startsWith('/dashboard/contact')) return 'Contact';
    return 'Gallery';
  });

  readonly userInitials = computed(() => {
    const name = this.currentUser()?.fullName?.trim();
    if (!name) return 'EA';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  });

  readonly userRoleLabel = computed(() =>
    this.authService.isSuperAdmin() ? 'Super Admin' : 'Lead Photographer',
  );

  ngOnInit() {
    void this.notificationService.connect();
    this.routerSub = this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => {
        this.activeUrl.set(event.urlAfterRedirects.split('?')[0]);
      });
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
    this.notificationService.disconnect();
  }

  toggleSidebarCollapse() {
    this.isSidebarCollapsed.update((collapsed) => !collapsed);
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
  }

  isGalleryActive(): boolean {
    const url = this.activeUrl();
    return (
      url === '/dashboard' ||
      url.startsWith('/dashboard/create') ||
      url.startsWith('/dashboard/upload')
    );
  }

  isEventsActive(): boolean {
    return this.activeUrl().startsWith('/dashboard/events');
  }

  isPaymentsActive(): boolean {
    return this.activeUrl().startsWith('/dashboard/payments');
  }

  logout() {
    this.notificationService.disconnect();
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
