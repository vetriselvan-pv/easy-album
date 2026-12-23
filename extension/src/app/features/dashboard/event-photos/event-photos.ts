import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  EventPhotoItem,
  EventPhotoSummary,
  GalleryService,
} from '../../../core/services/gallery.service';

@Component({
  selector: 'app-event-photos',
  imports: [CommonModule, RouterModule],
  templateUrl: './event-photos.html',
})
export class EventPhotos implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  private readonly pageSize = 12;
  private observer: IntersectionObserver | null = null;

  readonly scrollSentinel = viewChild<ElementRef<HTMLElement>>('scrollSentinel');

  eventId = signal<string>('');
  eventInfo = signal<EventPhotoSummary | null>(null);
  photos = signal<EventPhotoItem[]>([]);
  page = signal<number>(0);
  total = signal<number>(0);
  hasMore = signal<boolean>(true);

  isLoading = signal<boolean>(true);
  isLoadingMore = signal<boolean>(false);
  error = signal<string>('');
  activePhoto = signal<EventPhotoItem | null>(null);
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

  async ngOnInit() {
    const id = this.route.snapshot.paramMap.get('eventId') || '';
    this.eventId.set(id);
    if (!id) {
      this.router.navigate(['/dashboard/events']);
      return;
    }

    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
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

    this.galleryService.getEventPhotos(this.eventId(), nextPage, this.pageSize).subscribe({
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

        this.isLoading.set(false);
        this.isLoadingMore.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to load event photos');
        this.isLoading.set(false);
        this.isLoadingMore.set(false);
      },
    });
  }

  openLightbox(photo: EventPhotoItem) {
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
