import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { GalleryService, Shoot, ShootStatus } from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-gallery-list',
  imports: [CommonModule, RouterModule],
  templateUrl: './gallery-list.html',
})
export class GalleryList implements OnInit {
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private router = inject(Router);

  galleries = signal<Shoot[]>([]);
  isLoading = signal(true);
  error = signal('');

  private readonly baseUrl = 'http://localhost:4200/#/client/';

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.fetchGalleries();
  }

  fetchGalleries() {
    this.isLoading.set(true);
    this.error.set('');
    this.galleryService.getShoots().subscribe({
      next: (data) => {
        this.galleries.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
        this.error.set(err.error?.error || 'Failed to load shoots');
        this.isLoading.set(false);
      },
    });
  }

  publishShoot(shoot: Shoot) {
    this.galleryService.updateShootStatus(shoot.id, 'SELECTION_OPEN').subscribe({
      next: () => this.updateLocalStatus(shoot.id, 'SELECTION_OPEN'),
      error: (err) => this.error.set(err.error?.error || 'Failed to open shoot for selection'),
    });
  }

  markPaid(shoot: Shoot) {
    this.galleryService.updateShootStatus(shoot.id, 'PAID').subscribe({
      next: () => this.updateLocalStatus(shoot.id, 'PAID'),
      error: (err) => this.error.set(err.error?.error || 'Failed to mark shoot as paid'),
    });
  }

  private updateLocalStatus(shootId: string, status: ShootStatus) {
    this.galleries.update((list) =>
      list.map((item) => (item.id === shootId ? { ...item, status } : item)),
    );
  }

  copyLink(shareToken?: string) {
    if (!shareToken) {
      this.error.set('Share token is unavailable for this shoot.');
      return;
    }
    const url = `${this.baseUrl}${shareToken}`;
    navigator.clipboard.writeText(url).then(() => {
      alert('Link copied to clipboard!');
    });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
