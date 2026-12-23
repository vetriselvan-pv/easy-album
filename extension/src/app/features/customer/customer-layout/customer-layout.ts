import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-customer-layout',
  imports: [CommonModule, RouterModule],
  templateUrl: './customer-layout.html',
})
export class CustomerLayout {
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly currentUser = this.authService.currentUser;
  readonly isMobileMenuOpen = signal(false);
  readonly currentYear = new Date().getFullYear();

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
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
