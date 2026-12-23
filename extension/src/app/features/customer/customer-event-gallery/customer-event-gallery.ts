import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  CustomerEventDetail,
  CustomerPhotoItem,
  CustomerService,
} from '../../../core/services/customer.service';

@Component({
  selector: 'app-customer-event-gallery',
  imports: [CommonModule, RouterModule],
  templateUrl: './customer-event-gallery.html',
})
export class CustomerEventGallery implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private customerService = inject(CustomerService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  private readonly pageSize = 12;
  private observer: IntersectionObserver | null = null;

  readonly scrollSentinel = viewChild<ElementRef<HTMLElement>>('scrollSentinel');

  eventId = signal('');
  eventInfo = signal<CustomerEventDetail | null>(null);
  photos = signal<CustomerPhotoItem[]>([]);
  page = signal(0);
  total = signal(0);
  hasMore = signal(true);

  // Map of selected photoId -> image fileName so submitted payload includes file names.
  selectedPhotos = signal<Map<string, string>>(new Map());
  selectedCount = computed(() => this.selectedPhotos().size);
  selectedFileNames = computed(() => Array.from(this.selectedPhotos().values()));

  isSelectionOpen = computed(() => this.eventInfo()?.status === 'SELECTION_OPEN');
  selectionLimit = computed(() => this.eventInfo()?.selectionLimit ?? 50);

  isLoading = signal(true);
  isLoadingMore = signal(false);
  isSubmitting = signal(false);
  showSubmitModal = signal(false);
  submittedFileNames = signal<string[] | null>(null);
  error = signal('');
  selectionNotice = signal('');

  activePhoto = signal<CustomerPhotoItem | null>(null);
  failedImageIds = signal<Set<string>>(new Set());

  constructor() {
    effect(() => {
      const sentinelRef = this.scrollSentinel();
      this.disconnectObserver();

      if (!sentinelRef || typeof IntersectionObserver === 'undefined') {
        return;
      }

      this.observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            this.loadNextPage();
          }
        },
        { rootMargin: '200px' },
      );
      this.observer.observe(sentinelRef.nativeElement);
    });

    this.destroyRef.onDestroy(() => {
      this.disconnectObserver();
      document.body.style.overflow = '';
    });
  }

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('eventId') || '';
    this.eventId.set(id);
    if (!id) {
      this.router.navigate(['/customer/events']);
      return;
    }
    this.loadNextPage();
  }

  loadNextPage() {
    if (!this.hasMore() || this.isLoadingMore()) return;
    if (this.page() > 0 && this.isLoading()) return;

    const nextPage = this.page() + 1;
    if (nextPage === 1) {
      this.isLoading.set(true);
    } else {
      this.isLoadingMore.set(true);
    }
    this.error.set('');

    this.customerService.getEventPhotos(this.eventId(), nextPage, this.pageSize).subscribe({
      next: (res) => {
        this.eventInfo.set(res.event);
        this.page.set(res.page);
        this.total.set(res.total);
        this.hasMore.set(res.hasMore);

        this.photos.update((existing) => {
          const seen = new Set(existing.map((item) => item.id));
          const merged = [...existing];
          for (const item of res.photos) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });

        // Pre-populate already-selected photos returned on this page.
        this.selectedPhotos.update((current) => {
          const next = new Map(current);
          const serverSelectedIds = new Set(res.selectedPhotoIds ?? []);
          for (const photo of res.photos) {
            if ((photo.selected || serverSelectedIds.has(photo.id)) && !next.has(photo.id)) {
              next.set(photo.id, photo.fileName);
            }
          }
          return next;
        });

        this.isLoading.set(false);
        this.isLoadingMore.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to load gallery photos');
        this.isLoading.set(false);
        this.isLoadingMore.set(false);
      },
    });
  }

  isSelected(photoId: string): boolean {
    return this.selectedPhotos().has(photoId);
  }

  toggleSelection(photo: CustomerPhotoItem, event: Event) {
    event.stopPropagation();
    if (!this.isSelectionOpen() || this.submittedFileNames() !== null) return;

    this.selectionNotice.set('');
    const current = new Map(this.selectedPhotos());
    if (current.has(photo.id)) {
      current.delete(photo.id);
    } else {
      if (current.size >= this.selectionLimit()) {
        this.selectionNotice.set(`You can select up to ${this.selectionLimit()} photos.`);
        return;
      }
      current.set(photo.id, photo.fileName);
    }
    this.selectedPhotos.set(current);
  }

  openSubmitModal() {
    if (!this.isSelectionOpen() || this.selectedCount() === 0) return;
    this.error.set('');
    this.showSubmitModal.set(true);
  }

  confirmSubmit() {
    if (this.isSubmitting() || this.selectedCount() === 0) return;

    this.isSubmitting.set(true);
    this.error.set('');

    const selections = Array.from(this.selectedPhotos().entries()).map(([photoId, fileName]) => ({
      photoId,
      fileName,
    }));

    this.customerService.submitSelections(this.eventId(), selections).subscribe({
      next: (res) => {
        this.submittedFileNames.set(res.fileNames);
        const currentInfo = this.eventInfo();
        if (currentInfo) {
          this.eventInfo.set({ ...currentInfo, status: res.status });
        }
        this.showSubmitModal.set(false);
        this.isSubmitting.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to submit selections');
        this.showSubmitModal.set(false);
        this.isSubmitting.set(false);
      },
    });
  }

  openLightbox(photo: CustomerPhotoItem) {
    this.activePhoto.set(photo);
    document.body.style.overflow = 'hidden';
  }

  closeLightbox() {
    this.activePhoto.set(null);
    document.body.style.overflow = '';
  }

  markImageFailed(photoId: string) {
    this.failedImageIds.update((current) => {
      const next = new Set(current);
      next.add(photoId);
      return next;
    });
  }

  hasImageFailed(photoId: string): boolean {
    return this.failedImageIds().has(photoId);
  }

  private disconnectObserver() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
