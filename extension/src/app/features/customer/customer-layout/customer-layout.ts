import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { NotificationBell } from '../../../shared/notification-bell/notification-bell';

@Component({
  selector: 'app-customer-layout',
  imports: [CommonModule, RouterModule, NotificationBell],
  templateUrl: './customer-layout.html',
})
export class CustomerLayout implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private notificationService = inject(NotificationService);
  private router = inject(Router);

  readonly currentUser = this.authService.currentUser;
  readonly isMobileMenuOpen = signal(false);
  readonly currentYear = new Date().getFullYear();

  ngOnInit() {
    void this.notificationService.connect();
  }

  ngOnDestroy() {
    this.notificationService.disconnect();
  }

  toggleMobileMenu() {
    this.isMobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu() {
    this.isMobileMenuOpen.set(false);
  }

  isGalleryActive(): boolean {
    const url = this.router.url.split('?')[0];
    return url.startsWith('/customer/events') || url === '/customer';
  }

  logout() {
    this.notificationService.disconnect();
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
