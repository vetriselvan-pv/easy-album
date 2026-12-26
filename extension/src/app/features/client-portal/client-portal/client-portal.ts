import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormField, form, pattern, required } from '@angular/forms/signals';
import { ActivatedRoute } from '@angular/router';
import { PinFormModel } from '../../../core/model/gallery.model';
import {
  ClientPhoto,
  ClientShootInfo,
  DownloadItem,
  GalleryService,
} from '../../../core/services/gallery.service';

@Component({
  selector: 'app-client-portal',
  imports: [CommonModule, FormField],
  templateUrl: './client-portal.html',
})
export class ClientPortal implements OnInit {
  private route = inject(ActivatedRoute);
  private galleryService = inject(GalleryService);

  shareToken = signal<string>('');
  shootId = signal<string>('');
  sessionToken = signal<string>('');
  shoot = signal<ClientShootInfo | null>(null);
  photos = signal<ClientPhoto[]>([]);

  wishlistPhotoIds = signal<Set<string>>(new Set());
  isSubmitted = signal<boolean>(false);
  isLocked = signal<boolean>(false);
  updateNotice = signal<string>('');

  // PIN gate state
  needsPin = signal<boolean>(true);
  pinError = signal<string>('');
  isUnlocking = signal<boolean>(false);
  readonly pinModel = signal<PinFormModel>({ pin: '' });
  readonly pinForm = form(this.pinModel, (p) => {
    required(p.pin);
    pattern(p.pin, /^\d{4,12}$/);
  });

  // UI state
  isLoading = signal<boolean>(false);
  error = signal<string>('');
  activePhoto = signal<ClientPhoto | null>(null);
  showSubmissionModal = signal<boolean>(false);
  isSaving = signal<boolean>(false);

  // Paid original downloads (presigned R2 GET URLs)
  isLoadingDownloads = signal<boolean>(false);
  downloads = signal<DownloadItem[]>([]);
  downloadError = signal<string>('');

  ngOnInit() {
    const token = this.route.snapshot.paramMap.get('token') || '';
    this.shareToken.set(token);
    if (!token) {
      this.needsPin.set(false);
      this.error.set('Invalid or missing gallery token.');
    }
  }

  unlockGallery(event?: Event) {
    event?.preventDefault();
    this.pinForm().markAsTouched();
    if (this.pinForm().invalid() || !this.shareToken()) return;

    this.isUnlocking.set(true);
    this.pinError.set('');

    const pin = this.pinModel().pin.trim();
    this.galleryService.requestClientAccess(this.shareToken(), pin).subscribe({
      next: (access) => {
        this.shootId.set(access.shootId);
        this.sessionToken.set(access.sessionToken);
        this.needsPin.set(false);
        this.isUnlocking.set(false);
        this.loadGallery();
      },
      error: (err) => {
        this.pinError.set(err.error?.error || 'Unable to access gallery with that PIN.');
        this.isUnlocking.set(false);
      },
    });
  }

  loadGallery() {
    this.isLoading.set(true);
    this.error.set('');

    this.galleryService.getClientShoot(this.shootId(), this.sessionToken()).subscribe({
      next: (data) => {
        this.shoot.set(data.shoot);
        this.photos.set(data.photos);
        this.isSubmitted.set(data.shoot.status === 'SELECTION_SUBMITTED');
        this.isLocked.set(
          data.shoot.status !== 'SELECTION_OPEN' && data.shoot.status !== 'SELECTION_SUBMITTED',
        );
        this.wishlistPhotoIds.set(
          new Set(data.photos.filter((photo) => photo.selected).map((photo) => photo.id)),
        );
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.needsPin.set(true);
          this.pinError.set('Your gallery session expired. Please enter your PIN again.');
        } else {
          this.error.set(err.error?.error || 'Failed to load gallery.');
        }
        this.isLoading.set(false);
      },
    });
  }

  toggleWishlist(photoId: string, event: Event) {
    event.stopPropagation();
    const shoot = this.shoot();
    if (this.isLocked() || !shoot) return;

    const currentSet = new Set(this.wishlistPhotoIds());
    const nextSelected = !currentSet.has(photoId);

    if (nextSelected && currentSet.size >= shoot.selectionLimit) {
      alert(`You can only select up to ${shoot.selectionLimit} photos.`);
      return;
    }

    if (nextSelected) {
      currentSet.add(photoId);
    } else {
      currentSet.delete(photoId);
    }
    this.wishlistPhotoIds.set(currentSet);
    this.isSaving.set(true);

    this.galleryService
      .toggleClientSelection(shoot.id, photoId, nextSelected, this.sessionToken())
      .subscribe({
        next: (res) => {
          this.wishlistPhotoIds.set(new Set(res.photoIds));
          this.isSaving.set(false);
        },
        error: (err) => {
          const revertedSet = new Set(this.wishlistPhotoIds());
          if (nextSelected) revertedSet.delete(photoId);
          else revertedSet.add(photoId);
          this.wishlistPhotoIds.set(revertedSet);
          this.isSaving.set(false);
          alert(err.error?.error || 'Failed to save selection. Please try again.');
        },
      });
  }

  openLightbox(photo: ClientPhoto) {
    this.activePhoto.set(photo);
    document.body.style.overflow = 'hidden';
  }

  closeLightbox() {
    this.activePhoto.set(null);
    document.body.style.overflow = '';
  }

  confirmSubmission() {
    const shoot = this.shoot();
    if (!shoot) return;
    this.isSaving.set(true);
    this.galleryService.submitClientSelection(shoot.id, this.sessionToken()).subscribe({
      next: (res) => {
        this.shoot.set({ ...shoot, status: res.status });
        this.isSubmitted.set(res.status === 'SELECTION_SUBMITTED');
        this.isLocked.set(res.status !== 'SELECTION_OPEN' && res.status !== 'SELECTION_SUBMITTED');
        this.showSubmissionModal.set(false);
        this.isSaving.set(false);
        this.updateNotice.set('Selection saved and sent to your photographer. You can still update it until approval.');
        setTimeout(() => this.updateNotice.set(''), 4000);
      },
      error: (err) => {
        alert(err.error?.error || 'Failed to submit gallery.');
        this.isSaving.set(false);
      },
    });
  }

  loadDownloads() {
    const shoot = this.shoot();
    if (!shoot) return;

    this.isLoadingDownloads.set(true);
    this.downloadError.set('');
    this.galleryService.getClientDownloads(shoot.id, this.sessionToken()).subscribe({
      next: (res) => {
        this.downloads.set(res.downloads);
        this.isLoadingDownloads.set(false);
      },
      error: (err) => {
        this.downloadError.set(err.error?.error || 'Downloads are not available yet.');
        this.isLoadingDownloads.set(false);
      },
    });
  }
}
