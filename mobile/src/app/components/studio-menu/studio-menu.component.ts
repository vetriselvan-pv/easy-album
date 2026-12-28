import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import {
  IonIcon,
  IonMenu,
  MenuController,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  albumsOutline,
  calendarOutline,
  cardOutline,
  closeOutline,
  eyeOutline,
  headsetOutline,
  imagesOutline,
  logOutOutline,
  moonOutline,
  peopleOutline,
  settingsOutline,
  shieldCheckmarkOutline,
  sunnyOutline,
} from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import {
  ADMIN_NAV_ITEMS,
  CUSTOMER_NAV_ITEMS,
  STUDIO_NAV_ITEMS,
  type MobileNavItem,
} from '../../core/navigation.config';

@Component({
  selector: 'app-studio-menu',
  templateUrl: 'studio-menu.component.html',
  imports: [IonMenu, IonIcon, RouterLink, RouterLinkActive],
})
export class StudioMenuComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly menuCtrl = inject(MenuController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly navItems = computed(() =>
    this.auth.user()?.role === 'customer' ? CUSTOMER_NAV_ITEMS : STUDIO_NAV_ITEMS,
  );
  protected readonly isSuperAdmin = computed(() => this.auth.user()?.role === 'super_admin');
  protected readonly adminNavItems = ADMIN_NAV_ITEMS;
  protected readonly homeRoute = computed(() =>
    this.auth.user()?.role === 'customer' ? '/my-galleries' : '/events',
  );
  protected readonly isDark = signal(document.documentElement.classList.contains('dark'));

  protected readonly displayName = computed(
    () => this.auth.user()?.fullName || this.auth.user()?.studioName || 'Photographer',
  );
  protected readonly studioName = computed(() => {
    if (this.auth.user()?.role === 'customer') return 'Client Portal';
    return this.auth.user()?.studioName || 'Easy Album Studio';
  });
  protected readonly roleLabel = computed(() => {
    const role = this.auth.user()?.role;
    if (role === 'super_admin') return 'Super Admin';
    if (role === 'customer') return 'Client Account';
    return 'Lead Photographer';
  });
  protected readonly initials = computed(() => {
    const parts = this.displayName().trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'EA';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  constructor() {
    addIcons({
      albumsOutline,
      calendarOutline,
      cardOutline,
      closeOutline,
      eyeOutline,
      headsetOutline,
      imagesOutline,
      logOutOutline,
      moonOutline,
      peopleOutline,
      settingsOutline,
      shieldCheckmarkOutline,
      sunnyOutline,
    });
  }

  protected async closeMenu(): Promise<void> {
    await this.menuCtrl.close('studio-menu');
  }

  protected async onNavClick(item: MobileNavItem): Promise<void> {
    await this.closeMenu();
    if (!item.route) {
      const toast = await this.toastCtrl.create({
        message: `${item.label} screen is not added yet.`,
        duration: 1800,
        position: 'bottom',
      });
      await toast.present();
    }
  }

  protected toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    document.documentElement.classList.toggle('dark', next);
  }

  protected async logout(): Promise<void> {
    await this.closeMenu();
    this.auth.logout();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
