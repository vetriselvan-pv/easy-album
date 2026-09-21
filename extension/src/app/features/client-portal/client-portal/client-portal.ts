import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { GalleryService, Gallery, Photo } from '../../../core/services/gallery.service';

@Component({
  selector: 'app-client-portal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './client-portal.html'
})
export class ClientPortal implements OnInit {
  private route = inject(ActivatedRoute);
  private galleryService = inject(GalleryService);

  token: string = '';
  gallery: Gallery | null = null;
  photos: Photo[] = [];
  
  // Wishlist state
  wishlistPhotoIds: Set<string> = new Set();
  isSubmitted = false;

  // UI State
  isLoading = true;
  error = '';
  activePhoto: Photo | null = null; // For Lightbox
  showSubmissionModal = false;
  isSaving = false;

  // Cloudflare R2 bucket base URL (placeholder, in reality returned by backend or configured here)
  private readonly cdnBaseUrl = 'https://pub-your-cloudflare-r2-domain.r2.dev/'; // Ideally this comes from environment

  ngOnInit() {
    this.token = this.route.snapshot.paramMap.get('token') || '';
    if (this.token) {
      this.loadGallery();
    } else {
      this.error = 'Invalid or missing gallery token.';
      this.isLoading = false;
    }
  }

  loadGallery() {
    this.galleryService.getGalleryByToken(this.token).subscribe({
      next: (data) => {
        this.gallery = data.gallery;
        this.photos = data.photos;
        this.isSubmitted = data.gallery.isSubmitted;
        
        // Fetch current wishlist
        this.galleryService.getWishlist(this.gallery._id).subscribe({
          next: (wishlistData) => {
            this.wishlistPhotoIds = new Set(wishlistData.photoIds);
            this.isLoading = false;
          },
          error: () => {
            this.isLoading = false;
            // Ignore wishlist fetch error, assume empty
          }
        });
      },
      error: () => {
        this.error = 'Failed to load gallery. The link might be invalid or expired.';
        this.isLoading = false;
      }
    });
  }

  toggleWishlist(photoId: string, event: Event) {
    event.stopPropagation(); // Prevent opening lightbox
    
    if (this.isSubmitted || !this.gallery) return;

    const limit = this.gallery.albumLimit;
    
    if (this.wishlistPhotoIds.has(photoId)) {
      this.wishlistPhotoIds.delete(photoId);
    } else {
      if (this.wishlistPhotoIds.size >= limit) {
        alert(`You can only select up to ${limit} photos.`);
        return;
      }
      this.wishlistPhotoIds.add(photoId);
    }

    // Auto-save to backend
    this.isSaving = true;
    this.galleryService.updateWishlist(this.gallery._id, Array.from(this.wishlistPhotoIds)).subscribe({
      next: () => this.isSaving = false,
      error: () => {
        // Revert on error
        alert('Failed to save selection. Please try again.');
        if (this.wishlistPhotoIds.has(photoId)) this.wishlistPhotoIds.delete(photoId);
        else this.wishlistPhotoIds.add(photoId);
        this.isSaving = false;
      }
    });
  }

  openLightbox(photo: Photo) {
    this.activePhoto = photo;
    document.body.style.overflow = 'hidden'; // Prevent scrolling
  }

  closeLightbox() {
    this.activePhoto = null;
    document.body.style.overflow = '';
  }

  confirmSubmission() {
    if (!this.gallery) return;
    this.isSaving = true;
    this.galleryService.submitWishlist(this.gallery._id).subscribe({
      next: () => {
        this.isSubmitted = true;
        this.showSubmissionModal = false;
        this.isSaving = false;
      },
      error: () => {
        alert('Failed to submit gallery.');
        this.isSaving = false;
      }
    });
  }

  getImageUrl(key: string) {
    return `${this.cdnBaseUrl}${key}`;
  }
}
