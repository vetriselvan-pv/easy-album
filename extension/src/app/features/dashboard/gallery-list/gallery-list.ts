import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { GalleryService, Gallery } from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-gallery-list',
  imports: [CommonModule, RouterModule],
  templateUrl: './gallery-list.html'
})
export class GalleryList implements OnInit {
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private router = inject(Router);

  galleries = signal<Gallery[]>([]);
  isLoading = signal(true);
  error = signal('');
  
  // Extension Base URL to construct client links
  // In a real extension this might be a dedicated domain or a chrome-extension:// URL
  private readonly baseUrl = 'http://localhost:4200/#/client/';

  ngOnInit() {
    this.fetchGalleries();
  }

  fetchGalleries() {
    this.isLoading.set(true);
    this.galleryService.getGalleries().subscribe({
      next: (data) => {
        this.galleries.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
        this.error.set('Failed to load galleries');
        this.isLoading.set(false);
      }
    });
  }

  copyLink(token: string) {
    const url = `${this.baseUrl}${token}`;
    navigator.clipboard.writeText(url).then(() => {
      // In a real app, show a toast notification here
      alert('Link copied to clipboard!');
    });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
