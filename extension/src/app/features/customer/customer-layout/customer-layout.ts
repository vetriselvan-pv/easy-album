import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationBell } from '../../../shared/notification-bell/notification-bell';

@Component({
  selector: 'app-customer-layout',
  imports: [CommonModule, RouterModule, NotificationBell],
  templateUrl: './customer-layout.html',
  styleUrl: './customer-layout.scss',
})
export class CustomerLayout implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);
  private routerSub?: Subscription;

  readonly currentUser = this.authService.currentUser;
  readonly isMobileMenuOpen = signal(false);
  readonly activeUrl = signal(this.router.url.split('?')[0]);
  readonly currentYear = new Date().getFullYear();

  readonly pageTitle = computed(() =>
    this.activeUrl().startsWith('/customer/contact') ? 'Contact' : 'Gallery',
  );

  readonly userInitials = computed(() => {
    const name = this.currentUser()?.fullName?.trim();
    if (!name) return 'C';
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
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

  toggleMobileMenu() {
    this.isMobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
  }

  isGalleryActive(): boolean {
    const url = this.activeUrl();
    return url.startsWith('/customer/events') || url === '/customer';
  }

  logout() {
    this.notificationService.disconnect();
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
