import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import {
  DataService,
  PhotoItem,
  isSelectionEditable,
  shootStatusLabel,
} from '../../core/data.service';

@Component({
  selector: 'app-customer-gallery',
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonFooter,
    IonButton,
    IonIcon,
    IonSpinner,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button defaultHref="/customer/events"></ion-back-button>
        </ion-buttons>
        <ion-title>{{ title() }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (error()) {
        <div class="ea-alert ea-alert--error">{{ error() }}</div>
      }
      @if (notice()) {
        <div class="ea-alert ea-alert--success">{{ notice() }}</div>
      }

      @if (loading()) {
        <div class="ea-empty"><ion-spinner name="crescent" color="primary"></ion-spinner></div>
      } @else if (photos().length === 0) {
        <div class="ea-empty">No photos uploaded yet.</div>
      } @else {
        <div class="photo-grid">
          @for (photo of photos(); track photo.id) {
            <div
              class="photo-tile"
              [class.is-selected]="selected().has(photo.id)"
              (click)="toggle(photo)"
            >
              <img [src]="photo.url" [alt]="photo.fileName" loading="lazy" />
              <div class="tile-check">
                <ion-icon
                  [name]="selected().has(photo.id) ? 'checkmark-circle' : 'ellipse-outline'"
                ></ion-icon>
              </div>
              <div class="tile-name ea-mono">{{ photo.fileName }}</div>
            </div>
          }
        </div>

        <ion-infinite-scroll [disabled]="!hasMore()" (ionInfinite)="loadMore($event)">
          <ion-infinite-scroll-content loadingText="Loading more photos..."></ion-infinite-scroll-content>
        </ion-infinite-scroll>
      }
    </ion-content>

    @if (canEdit() && photos().length > 0) {
      <ion-footer>
        <ion-toolbar>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 12px">
            <div style="font-size:13px" class="ea-tabular">
              <strong>{{ selectedCount() }}</strong> / {{ limit() }}
            </div>
            <div style="display:flex;gap:8px">
              <ion-button size="small" fill="outline" [disabled]="saving()" (click)="saveDraft()">
                <ion-icon name="save-outline" slot="start"></ion-icon>
                Save
              </ion-button>
              <ion-button
                size="small"
                [disabled]="saving() || selectedCount() === 0"
                (click)="submit()"
              >
                <ion-icon name="send-outline" slot="start"></ion-icon>
                {{ isSubmitted() ? 'Update' : 'Submit' }}
              </ion-button>
            </div>
          </div>
        </ion-toolbar>
      </ion-footer>
    }
  `,
  styles: [
    `
      .photo-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 10px;
        padding: 12px;
      }
      .photo-tile {
        position: relative;
        aspect-ratio: 3 / 4;
        border-radius: 10px;
        overflow: hidden;
        background: #efe8e7;
        border: 2px solid transparent;
      }
      .photo-tile.is-selected {
        border-color: #800020;
      }
      .photo-tile img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .tile-check {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 28px;
        height: 28px;
        border-radius: 9999px;
        background: rgba(255, 255, 255, 0.92);
        color: #800020;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 20px;
      }
      .tile-name {
        position: absolute;
        inset-inline: 0;
        bottom: 0;
        padding: 14px 8px 6px;
        font-size: 10px;
        color: #fff;
        background: linear-gradient(to top, rgba(0, 0, 0, 0.65), transparent);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ],
})
export class CustomerGalleryPage implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private data = inject(DataService);
  private auth = inject(AuthService);

  eventId = signal('');
  title = signal('Gallery');
  status = signal('');
  limit = signal(50);
  canEdit = signal(false);
  isSubmitted = computed(() => this.status() === 'SELECTION_SUBMITTED');

  photos = signal<PhotoItem[]>([]);
  page = signal(0);
  hasMore = signal(true);
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  notice = signal('');

  selected = signal<Map<string, string>>(new Map());
  selectedCount = computed(() => this.selected().size);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('eventId') || '';
    if (!id) {
      this.router.navigateByUrl('/customer/events');
      return;
    }
    this.eventId.set(id);
    this.loadPage(1);
  }

  private loadPage(pageNum: number, infiniteEvent?: CustomEvent) {
    this.data.getCustomerEventPhotos(this.eventId(), pageNum, 16).subscribe({
      next: (res) => {
        this.title.set(res.event.eventName || 'Gallery');
        this.status.set(res.event.status);
        this.limit.set(res.event.selectionLimit);
        this.canEdit.set(
          typeof res.event.canEditSelection === 'boolean'
            ? res.event.canEditSelection
            : isSelectionEditable(res.event.status),
        );
        this.page.set(res.page);
        this.hasMore.set(res.hasMore);

        this.photos.update((curr) => {
          const seen = new Set(curr.map((p) => p.id));
          return [...curr, ...res.photos.filter((p) => !seen.has(p.id))];
        });

        this.selected.update((curr) => {
          const next = new Map(curr);
          for (const item of res.selectedPhotos ?? []) {
            if (!next.has(item.photoId)) next.set(item.photoId, item.fileName);
          }
          for (const p of res.photos) {
            if (p.selected && !next.has(p.id)) next.set(p.id, p.fileName);
          }
          return next;
        });

        this.loading.set(false);
        (infiniteEvent?.target as HTMLIonInfiniteScrollElement | undefined)?.complete();
      },
      error: (err) => {
        if (err.status === 401) {
          this.auth.logout();
          this.router.navigateByUrl('/login', { replaceUrl: true });
          return;
        }
        this.error.set(err.error?.error || 'Failed to load gallery.');
        this.loading.set(false);
        (infiniteEvent?.target as HTMLIonInfiniteScrollElement | undefined)?.complete();
      },
    });
  }

  loadMore(event: CustomEvent) {
    if (!this.hasMore()) {
      (event.target as HTMLIonInfiniteScrollElement).complete();
      return;
    }
    this.loadPage(this.page() + 1, event);
  }

  toggle(photo: PhotoItem) {
    if (!this.canEdit()) return;
    this.error.set('');
    this.notice.set('');
    const next = new Map(this.selected());
    if (next.has(photo.id)) {
      next.delete(photo.id);
    } else {
      if (next.size >= this.limit()) {
        this.error.set(`Selection limit is ${this.limit()} photos.`);
        return;
      }
      next.set(photo.id, photo.fileName);
    }
    this.selected.set(next);
  }

  private payload() {
    return Array.from(this.selected().entries()).map(([photoId, fileName]) => ({
      photoId,
      fileName,
    }));
  }

  saveDraft() {
    this.saving.set(true);
    this.error.set('');
    this.data.saveCustomerSelections(this.eventId(), this.payload()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.status.set(res.status);
        this.notice.set(`Saved ${res.selectedCount} photo(s).`);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.error || 'Failed to save progress.');
      },
    });
  }

  submit() {
    if (this.selectedCount() === 0) return;
    this.saving.set(true);
    this.error.set('');
    this.data.submitCustomerSelections(this.eventId(), this.payload()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.status.set(res.status);
        this.notice.set(
          `${shootStatusLabel(res.status)}: ${res.selectedCount} photo(s) ${res.updated ? 'updated' : 'sent'}.`,
        );
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.error?.error || 'Failed to submit selection.');
      },
    });
  }
}
