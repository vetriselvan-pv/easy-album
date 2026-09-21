import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { GalleryService, Gallery } from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-gallery-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './gallery-list.html'
})
export class GalleryList implements OnInit {
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private router = inject(Router);

  galleries: Gallery[] = [];
  isLoading = true;
  error = '';
  
  // Extension Base URL to construct client links
  // In a real extension this might be a dedicated domain or a chrome-extension:// URL
  private readonly baseUrl = 'http://localhost:4200/#/client/';

  ngOnInit() {
    this.fetchGalleries();
  }

  fetchGalleries() {
    this.isLoading = true;
    this.galleryService.getGalleries().subscribe({
      next: (data) => {
        this.galleries = data;
        this.isLoading = false;
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
        this.error = 'Failed to load galleries';
        this.isLoading = false;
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
