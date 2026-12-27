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
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import {
  EventPhotoItem,
  EventPhotoSummary,
  GalleryService,
  Shoot,
  ShootStatus,
  getShootStatusLabel,
  isSelectionCompletedStatus,
} from '../../../core/services/gallery.service';
import {
  GalleryFormSubmitPayload,
  GalleryUpdateSubmitPayload,
} from '../../../core/model/gallery.model';
import { GalleryFormDrawer } from '../gallery-list/gallery-form-drawer/gallery-form-drawer';
import { SelectedFilesModal } from '../selected-files-modal/selected-files-modal';

@Component({
  selector: 'app-event-photos',
  imports: [CommonModule, RouterModule, GalleryFormDrawer, SelectedFilesModal],
  templateUrl: './event-photos.html',
})
export class EventPhotos implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private galleryService = inject(GalleryService);
  private clientService = inject(ClientService);
  private eventService = inject(EventService);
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

  clients = signal<Client[]>([]);
  allEvents = signal<PhotoEvent[]>([]);
  allShoots = signal<Shoot[]>([]);
  isLoadingGalleries = signal<boolean>(true);
  isGalleryDrawerOpen = signal<boolean>(false);
  editingGallery = signal<Shoot | null>(null);
  isLoadingMasters = signal<boolean>(false);
  isSavingGallery = signal<boolean>(false);
  galleryFormError = signal<string>('');
  successMessage = signal<string>('');

  readonly selectedClientId = computed(() => {
    const id = this.eventId();
    if (!id) return '';
    return this.allEvents().find((item) => item.id === id)?.clientId ?? '';
  });

  readonly eventGalleries = computed(() => {
    const id = this.eventId();
    const info = this.eventInfo();
    const eventName = info?.eventName?.trim().toLowerCase() ?? '';
    const clientName = info?.clientName?.trim().toLowerCase() ?? '';

    return this.allShoots().filter((shoot) => {
      if (shoot.eventId) {
        return shoot.eventId === id;
      }
      if (!eventName || !clientName) return false;
      return (
        shoot.title?.trim().toLowerCase() === eventName &&
        shoot.clientName?.trim().toLowerCase() === clientName
      );
    });
  });

  readonly primaryDraftGallery = computed(
    () => this.eventGalleries().find((g) => g.status === 'DRAFT') ?? null,
  );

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

    this.loadEventGalleries();
    this.loadNextPage();
  }

  loadEventGalleries() {
    this.isLoadingGalleries.set(true);
    this.galleryService.getShoots().subscribe({
      next: (shoots) => {
        this.allShoots.set(shoots);
        this.isLoadingGalleries.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.isLoadingGalleries.set(false);
      },
    });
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

  openCreateGalleryDrawer() {
    this.editingGallery.set(null);
    this.openDrawerWithMasters();
  }

  openEditGalleryDrawer(gallery: Shoot) {
    this.editingGallery.set(gallery);
    this.openDrawerWithMasters();
  }

  private openDrawerWithMasters() {
    this.galleryFormError.set('');
    this.isLoadingMasters.set(true);
    this.isGalleryDrawerOpen.set(true);

    forkJoin({
      clients: this.clientService.getClients(),
      events: this.eventService.getEvents(),
    }).subscribe({
      next: ({ clients, events }) => {
        this.clients.set(clients);
        this.allEvents.set(events);
        this.isLoadingMasters.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.galleryFormError.set(err.error?.error || 'Failed to load clients and events');
        this.isLoadingMasters.set(false);
      },
    });
  }

  closeGalleryDrawer() {
    this.isGalleryDrawerOpen.set(false);
    this.editingGallery.set(null);
    this.galleryFormError.set('');
  }

  handleCreateGallery(payload: GalleryFormSubmitPayload) {
    this.isSavingGallery.set(true);
    this.galleryFormError.set('');

    this.galleryService.createShoot(payload).subscribe({
      next: (created) => {
        this.allShoots.update((list) => [created, ...list]);
        this.isSavingGallery.set(false);
        this.closeGalleryDrawer();
        this.router.navigate(['/dashboard/upload', created.id]);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        const detail = err.error?.details?.[0]?.message;
        this.galleryFormError.set(detail || err.error?.error || 'Failed to create gallery');
        this.isSavingGallery.set(false);
      },
    });
  }

  handleUpdateGallery(payload: GalleryUpdateSubmitPayload) {
    this.isSavingGallery.set(true);
    this.galleryFormError.set('');

    const { shootId, ...body } = payload;
    this.galleryService.updateShoot(shootId, body).subscribe({
      next: (updated) => {
        this.allShoots.update((list) =>
          list.map((item) =>
            item.id === shootId
              ? {
                  ...item,
                  ...updated,
                  id: updated.id || item.id,
                  shareToken: updated.shareToken ?? item.shareToken,
                }
              : item,
          ),
        );
        this.isSavingGallery.set(false);
        this.closeGalleryDrawer();
        this.successMessage.set(`Gallery "${updated.title || 'settings'}" updated.`);
        setTimeout(() => this.successMessage.set(''), 3000);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        const detail = err.error?.details?.[0]?.message;
        this.galleryFormError.set(detail || err.error?.error || 'Failed to update gallery');
        this.isSavingGallery.set(false);
      },
    });
  }

  readonly statusLabel = getShootStatusLabel;
  readonly isSelectionCompleted = isSelectionCompletedStatus;

  selectedFilesShoot = signal<Shoot | null>(null);

  openSelectedFilesModal(shoot: Shoot) {
    this.selectedFilesShoot.set(shoot);
  }

  closeSelectedFilesModal() {
    this.selectedFilesShoot.set(null);
  }

  statusBadgeClass(status: ShootStatus): string {
    switch (status) {
      case 'PAID':
      case 'HANDOVER_TO_CLIENT':
      case 'APPROVED':
        return 'ea-badge ea-badge--success';
      case 'SELECTION_OPEN':
      case 'SELECTION_SUBMITTED':
      case 'ALBUM_PROOF_READY':
      case 'ALBUM_HARDCOPY_READY':
        return 'ea-badge ea-badge--primary';
      default:
        return 'ea-badge ea-badge--neutral';
    }
  }

  private disconnectObserver() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
  }
}
