import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { CustomerEventSummary, DataService, shootStatusLabel } from '../../core/data.service';

@Component({
  selector: 'app-customer-events',
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonSpinner,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>My Events</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      @if (error()) {
        <div class="ea-alert ea-alert--error">{{ error() }}</div>
      }

      @if (loading()) {
        <div class="ea-empty"><ion-spinner name="crescent" color="primary"></ion-spinner></div>
      } @else if (events().length === 0) {
        <div class="ea-empty">No events joined yet.</div>
      } @else {
        @for (ev of events(); track ev.id) {
          <ion-card>
            <ion-card-header>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <ion-card-title style="font-size:17px">{{ ev.eventName || 'Event' }}</ion-card-title>
                  <ion-card-subtitle>
                    {{ ev.studioName || 'Studio' }} · {{ ev.eventDate | date: 'mediumDate' : 'UTC' }}
                  </ion-card-subtitle>
                </div>
                <span class="ea-badge" [class]="badgeClass(ev.status)">
                  {{ statusLabel(ev.status) }}
                </span>
              </div>
            </ion-card-header>
            <ion-card-content>
              <p style="margin:0 0 10px;font-size:13px;color:#584141" class="ea-tabular">
                {{ ev.eventLocation }} · {{ ev.photoCount }} photos
                @if (ev.selectionLimit > 0) {
                  · Selected {{ ev.selectedCount }}/{{ ev.selectionLimit }}
                }
              </p>

              @if (canOpen(ev.status)) {
                <ion-button
                  size="small"
                  [fill]="ev.status === 'SELECTION_OPEN' ? 'solid' : 'outline'"
                  (click)="openGallery(ev.id)"
                >
                  {{ actionLabel(ev.status) }}
                </ion-button>
              }
            </ion-card-content>
          </ion-card>
        }
      }
    </ion-content>
  `,
})
export class CustomerEventsPage implements OnInit {
  private data = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  events = signal<CustomerEventSummary[]>([]);
  loading = signal(true);
  error = signal('');

  ngOnInit() {
    this.load();
  }

  load(event?: CustomEvent) {
    this.error.set('');
    this.data.getCustomerEvents().subscribe({
      next: (list) => {
        this.events.set(list);
        this.loading.set(false);
        event?.detail?.complete?.();
      },
      error: (err) => {
        if (err.status === 401) {
          this.auth.logout();
          this.router.navigateByUrl('/login', { replaceUrl: true });
          return;
        }
        this.error.set(err.error?.error || 'Failed to load events.');
        this.loading.set(false);
        event?.detail?.complete?.();
      },
    });
  }

  statusLabel(status: string): string {
    return status === 'UPCOMING' ? 'Upcoming' : shootStatusLabel(status);
  }

  badgeClass(status: string): string {
    if (status === 'PAID' || status === 'HANDOVER_TO_CLIENT' || status === 'APPROVED') {
      return 'ea-badge--success';
    }
    if (status === 'UPCOMING' || status === 'DRAFT') return 'ea-badge--neutral';
    return 'ea-badge--primary';
  }

  canOpen(status: string): boolean {
    return status !== 'UPCOMING' && status !== 'DRAFT';
  }

  actionLabel(status: string): string {
    if (status === 'SELECTION_OPEN') return 'Select Photos';
    if (status === 'SELECTION_SUBMITTED') return 'Update Selection';
    return 'View Photos';
  }

  openGallery(eventId: string) {
    this.router.navigate(['/customer/events', eventId, 'photos']);
  }
}
