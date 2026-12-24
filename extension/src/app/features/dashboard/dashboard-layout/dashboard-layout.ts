import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { NavItem, getNavItemsForRole } from '../../../core/navigation.config';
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
  readonly isMobileMenuOpen = signal(false);
  readonly isSidebarCollapsed = signal(false);
  readonly activeUrl = signal(this.router.url.split('?')[0]);
  readonly currentYear = new Date().getFullYear();

  readonly currentRole = computed(() => {
    // Re-evaluate when currentUser signal changes (e.g. login/session load/logout).
    this.currentUser();
    return this.authService.userRole();
  });

  readonly mainNavItems = computed(() => getNavItemsForRole(this.currentRole(), 'main'));
  readonly adminNavItems = computed(() => getNavItemsForRole(this.currentRole(), 'admin'));

  readonly pageTitle = computed(() => {
    const active = [...this.mainNavItems(), ...this.adminNavItems()].find((item) =>
      this.isNavActive(item),
    );
    return active?.label ?? 'Gallery';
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

  readonly userRoleLabel = computed(() => {
    const role = this.currentRole();
    if (role === 'super_admin') return 'Super Admin';
    if (role === 'customer') return 'Customer';
    return 'Lead Photographer';
  });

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

  isNavActive(item: NavItem): boolean {
    const url = this.activeUrl();
    if (item.exact && url === item.route) return true;
    if (!item.exact && (url === item.route || url.startsWith(`${item.route}/`))) return true;
    return item.matchPrefixes?.some((prefix) => url.startsWith(prefix)) ?? false;
  }

  logout() {
    this.notificationService.disconnect();
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
