import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { GalleryService, Gallery, Photo } from '../../../core/services/gallery.service';

@Component({
  selector: 'app-client-portal',
  imports: [CommonModule],
  templateUrl: './client-portal.html'
})
export class ClientPortal implements OnInit {
  private route = inject(ActivatedRoute);
  private galleryService = inject(GalleryService);

  token = signal<string>('');
  gallery = signal<Gallery | null>(null);
  photos = signal<Photo[]>([]);
  
  // Wishlist state
  wishlistPhotoIds = signal<Set<string>>(new Set());
  isSubmitted = signal<boolean>(false);

  // UI State
  isLoading = signal<boolean>(true);
  error = signal<string>('');
  activePhoto = signal<Photo | null>(null); // For Lightbox
  showSubmissionModal = signal<boolean>(false);
  isSaving = signal<boolean>(false);

  // Cloudflare R2 bucket base URL (placeholder, in reality returned by backend or configured here)
  private readonly cdnBaseUrl = 'https://pub-your-cloudflare-r2-domain.r2.dev/'; // Ideally this comes from environment

  ngOnInit() {
    const t = this.route.snapshot.paramMap.get('token') || '';
    this.token.set(t);
    if (t) {
      this.loadGallery();
    } else {
      this.error.set('Invalid or missing gallery token.');
      this.isLoading.set(false);
    }
  }

  loadGallery() {
    this.galleryService.getGalleryByToken(this.token()).subscribe({
      next: (data) => {
        this.gallery.set(data.gallery);
        this.photos.set(data.photos);
        this.isSubmitted.set(data.gallery.isSubmitted);
        
        // Fetch current wishlist
        this.galleryService.getWishlist(data.gallery._id).subscribe({
          next: (wishlistData) => {
            this.wishlistPhotoIds.set(new Set(wishlistData.photoIds));
            this.isLoading.set(false);
          },
          error: () => {
            this.isLoading.set(false);
            // Ignore wishlist fetch error, assume empty
          }
        });
      },
      error: () => {
        this.error.set('Failed to load gallery. The link might be invalid or expired.');
        this.isLoading.set(false);
      }
    });
  }

  toggleWishlist(photoId: string, event: Event) {
    event.stopPropagation(); // Prevent opening lightbox
    
    if (this.isSubmitted() || !this.gallery()) return;

    const limit = this.gallery()!.albumLimit;
    const currentSet = new Set(this.wishlistPhotoIds());
    
    if (currentSet.has(photoId)) {
      currentSet.delete(photoId);
    } else {
      if (currentSet.size >= limit) {
        alert(`You can only select up to ${limit} photos.`);
        return;
      }
      currentSet.add(photoId);
    }
    
    this.wishlistPhotoIds.set(currentSet);

    // Auto-save to backend
    this.isSaving.set(true);
    this.galleryService.updateWishlist(this.gallery()!._id, Array.from(currentSet)).subscribe({
      next: () => this.isSaving.set(false),
      error: () => {
        // Revert on error
        alert('Failed to save selection. Please try again.');
        const revertedSet = new Set(this.wishlistPhotoIds());
        if (revertedSet.has(photoId)) revertedSet.delete(photoId);
        else revertedSet.add(photoId);
        this.wishlistPhotoIds.set(revertedSet);
        this.isSaving.set(false);
      }
    });
  }

  openLightbox(photo: Photo) {
    this.activePhoto.set(photo);
    document.body.style.overflow = 'hidden'; // Prevent scrolling
  }

  closeLightbox() {
    this.activePhoto.set(null);
    document.body.style.overflow = '';
  }

  confirmSubmission() {
    if (!this.gallery()) return;
    this.isSaving.set(true);
    this.galleryService.submitWishlist(this.gallery()!._id).subscribe({
      next: () => {
        this.isSubmitted.set(true);
        this.showSubmissionModal.set(false);
        this.isSaving.set(false);
      },
      error: () => {
        alert('Failed to submit gallery.');
        this.isSaving.set(false);
      }
    });
  }

  getImageUrl(key: string) {
    return `${this.cdnBaseUrl}${key}`;
  }
}
