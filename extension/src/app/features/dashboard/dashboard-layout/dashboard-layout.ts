import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-dashboard-layout',
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard-layout.html',
})
export class DashboardLayout {
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly currentUser = this.authService.currentUser;
  readonly isSuperAdmin = () => this.authService.isSuperAdmin();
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
    return (
      url === '/dashboard' ||
      url.startsWith('/dashboard/create') ||
      url.startsWith('/dashboard/upload')
    );
  }

  isEventsActive(): boolean {
    const url = this.router.url.split('?')[0];
    return url.startsWith('/dashboard/events');
  }

  logout() {
    this.authService.logout();
    this.closeMobileMenu();
    this.router.navigate(['/login']);
  }
}
