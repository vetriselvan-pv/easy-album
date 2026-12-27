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
import { DataService, EventItem } from '../../core/data.service';

@Component({
  selector: 'app-events',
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
        <ion-title>Events</ion-title>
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
        <div class="ea-empty">No events scheduled yet.</div>
      } @else {
        @for (ev of events(); track ev.id) {
          <ion-card>
            <ion-card-header>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <ion-card-title style="font-size:17px">
                    {{ ev.eventName || ev.client?.name || 'Scheduled Event' }}
                  </ion-card-title>
                  <ion-card-subtitle>
                    {{ ev.client?.name || '—' }} · {{ ev.eventDate | date: 'mediumDate' : 'UTC' }}
                  </ion-card-subtitle>
                </div>
                <strong class="ea-tabular" style="color:#800020">
                  ₹{{ (ev.feeAmount ?? 0) | number: '1.2-2' }}
                </strong>
              </div>
            </ion-card-header>
            <ion-card-content>
              <p style="margin:0 0 6px;color:#584141;font-size:13px">{{ ev.eventLocation }}</p>
              <p style="margin:0 0 10px;font-size:13px" class="ea-tabular">
                Primary: {{ ev.eventContact }}
                @if (ev.alternatePhone) {
                  · Alt: {{ ev.alternatePhone }}
                }
              </p>

              @if (ev.services.length > 0) {
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">
                  @for (s of ev.services; track s) {
                    <span class="ea-badge ea-badge--primary">{{ s }}</span>
                  }
                </div>
              }

              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <ion-button size="small" fill="outline" (click)="openPayments(ev.id)">
                  Payments
                </ion-button>
                <ion-button size="small" fill="clear" (click)="copyId(ev.id)">
                  {{ copiedId() === ev.id ? 'Copied ID' : 'Copy ID' }}
                </ion-button>
              </div>
            </ion-card-content>
          </ion-card>
        }
      }
    </ion-content>
  `,
})
export class EventsPage implements OnInit {
  private data = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  events = signal<EventItem[]>([]);
  loading = signal(true);
  error = signal('');
  copiedId = signal('');

  ngOnInit() {
    this.load();
  }

  load(event?: CustomEvent) {
    this.error.set('');
    this.data.getEvents().subscribe({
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

  openPayments(eventId: string) {
    this.router.navigate(['/studio/payments'], { queryParams: { eventId } });
  }

  copyId(id: string) {
    navigator.clipboard?.writeText(id).then(() => {
      this.copiedId.set(id);
      setTimeout(() => this.copiedId.set(''), 2000);
    });
  }
}
