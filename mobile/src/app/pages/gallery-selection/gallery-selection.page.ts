import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  ToastController,
  type InfiniteScrollCustomEvent,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBackOutline, closeOutline, heartOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import {
  CUSTOMER_STATUS_LABELS,
  type CustomerEventStatus,
  type CustomerPhotoItem,
  type SelectedPhotoRef,
} from '../../core/model/customer.model';
import { CustomerService } from '../../core/services/customer.service';
import { NotificationsService } from '../../core/services/notifications.service';

@Component({
  selector: 'app-gallery-selection',
  templateUrl: 'gallery-selection.page.html',
  styleUrls: ['gallery-selection.page.scss'],
  imports: [
    DatePipe,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonModal,
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
  ],
})
export class GallerySelectionPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly customerApi = inject(CustomerService);
  private readonly notifications = inject(NotificationsService);
  private readonly toastCtrl = inject(ToastController);

  protected readonly statusLabels = CUSTOMER_STATUS_LABELS;

  protected readonly eventId = signal('');
  protected readonly eventTitle = signal('Gallery');
  protected readonly eventDate = signal<string | null>(null);
  protected readonly studioName = signal('');
  protected readonly status = signal<CustomerEventStatus>('UPCOMING');
  protected readonly canEditSelection = signal(false);
  protected readonly selectionLimit = signal(50);

  protected readonly photos = signal<CustomerPhotoItem[]>([]);
  protected readonly photoTotal = signal(0);
  protected readonly photoPage = signal(1);
  protected readonly hasMorePhotos = signal(false);

  // Full cross-page selection map (photoId -> fileName)
  protected readonly selectedMap = signal<Map<string, string>>(new Map());
  protected readonly selectedCount = computed(() => this.selectedMap().size);
  protected readonly isAlreadySubmitted = computed(
    () => this.status() === 'SELECTION_SUBMITTED',
  );

  protected readonly isLoading = signal(true);
  protected readonly isLoadingMore = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly errorMessage = signal('');

  protected readonly lightboxPhoto = signal<CustomerPhotoItem | null>(null);

  constructor() {
    addIcons({ arrowBackOutline, closeOutline, heartOutline });
  }

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('eventId')?.trim() ?? '';
    if (!id) {
      this.errorMessage.set('Missing gallery event ID.');
      this.isLoading.set(false);
      return;
    }
    this.eventId.set(id);
    await this.loadPhotos(1, true);
  }

  protected async goBack(): Promise<void> {
    const fromStudio = this.route.snapshot.queryParamMap.get('from') === 'gallery';
    const isCustomer = this.auth.user()?.role === 'customer';
    const target = !isCustomer && fromStudio ? '/gallery' : '/my-galleries';
    await this.router.navigateByUrl(target);
  }

  protected async handleRefresh(event: RefresherCustomEvent): Promise<void> {
    if (this.eventId()) {
      await this.loadPhotos(1, true);
    }
    await event.target.complete();
  }

  protected async onInfiniteScroll(event: InfiniteScrollCustomEvent): Promise<void> {
    if (this.hasMorePhotos() && !this.isLoadingMore()) {
      await this.loadPhotos(this.photoPage() + 1, false);
    }
    await event.target.complete();
  }

  protected statusBadgeClass(status: CustomerEventStatus): string {
    switch (status) {
      case 'SELECTION_OPEN':
        return 'ea-badge--primary';
      case 'SELECTION_SUBMITTED':
        return 'ea-badge--warning';
      case 'ALBUM_PROOF_READY':
      case 'ALBUM_HARDCOPY_READY':
      case 'HANDOVER_TO_CLIENT':
        return 'ea-badge--info';
      case 'APPROVED':
      case 'PAID':
        return 'ea-badge--success';
      default:
        return 'ea-badge--neutral';
    }
  }

  protected isPhotoSelected(photoId: string): boolean {
    return this.selectedMap().has(photoId);
  }

  protected onCheckboxChange(photo: CustomerPhotoItem, event: Event): void {
    event.stopPropagation();
    const checkbox = event.target as HTMLInputElement;
    const wantSelected = checkbox.checked;

    if (!this.canEditSelection()) {
      checkbox.checked = this.isPhotoSelected(photo.id);
      void this.showToast('Selection is locked for this gallery.');
      return;
    }

    const next = new Map(this.selectedMap());
    if (wantSelected) {
      if (!next.has(photo.id)) {
        if (next.size >= this.selectionLimit()) {
          checkbox.checked = false;
          void this.showToast(`Selection limit is ${this.selectionLimit()} photos.`);
          return;
        }
        next.set(photo.id, photo.fileName);
      }
    } else {
      next.delete(photo.id);
    }
    this.selectedMap.set(next);
  }

  protected async saveProgress(): Promise<void> {
    if (!this.eventId() || !this.canEditSelection()) return;
    this.isSaving.set(true);
    try {
      const res = await this.customerApi.saveSelections(
        this.eventId(),
        this.buildSelectionPayload(),
      );
      this.status.set(res.status);
      await this.showToast(`Saved ${res.selectedCount} selection(s).`);
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not save selections.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async submitSelections(): Promise<void> {
    if (!this.eventId() || !this.canEditSelection()) return;
    const payload = this.buildSelectionPayload();
    if (payload.length === 0) {
      await this.showToast('Select at least one photo before submitting.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      const res = await this.customerApi.submitSelections(this.eventId(), payload);
      this.status.set(res.status);
      await this.showToast(
        res.updated
          ? `Updated ${res.selectedCount} selected photo(s).`
          : `Submitted ${res.selectedCount} selected photo(s)!`,
      );
      void this.notifications.refresh();
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not submit selections.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private buildSelectionPayload(): SelectedPhotoRef[] {
    return Array.from(this.selectedMap().entries()).map(([photoId, fileName]) => ({
      photoId,
      fileName,
    }));
  }

  private async loadPhotos(page: number, reset: boolean): Promise<void> {
    if (reset) {
      this.isLoading.set(true);
      this.errorMessage.set('');
    } else {
      this.isLoadingMore.set(true);
    }

    try {
      const res = await this.customerApi.getEventPhotos(this.eventId(), page, 12);
      this.eventTitle.set(res.event.eventName || res.event.clientName || 'Gallery');
      this.eventDate.set(res.event.eventDate ?? null);
      this.studioName.set(res.event.studioName);
      this.status.set(res.event.status);
      this.canEditSelection.set(res.event.canEditSelection);
      this.selectionLimit.set(res.event.selectionLimit || 50);

      if (reset) {
        const nextMap = new Map<string, string>();
        for (const item of res.selectedPhotos ?? []) {
          nextMap.set(item.photoId, item.fileName);
        }
        this.selectedMap.set(nextMap);
      }

      this.photos.update((prev) => (reset ? res.photos : [...prev, ...res.photos]));
      this.photoTotal.set(res.total);
      this.photoPage.set(res.page);
      this.hasMorePhotos.set(res.hasMore);
    } catch (err) {
      const msg = this.extractError(err, 'Could not load gallery photos.');
      if (reset) {
        this.errorMessage.set(msg);
        this.photos.set([]);
      } else {
        await this.showToast(msg);
      }
    } finally {
      this.isLoading.set(false);
      this.isLoadingMore.set(false);
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2200,
      position: 'bottom',
    });
    await toast.present();
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string; message?: string } | null;
      if (body?.error) return body.error;
      if (body?.message) return body.message;
    }
    return fallback;
  }
}
