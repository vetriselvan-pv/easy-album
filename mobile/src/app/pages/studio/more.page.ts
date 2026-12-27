import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonModal,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { getApiBaseUrl, setApiBaseUrl } from '../../core/api.config';
import { AuthService } from '../../core/auth.service';
import {
  AdminOverview,
  DataService,
  PhotographerDetailsResponse,
  PhotographerSummary,
  shootStatusLabel,
} from '../../core/data.service';

@Component({
  selector: 'app-more',
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonItem,
    IonInput,
    IonButton,
    IonButtons,
    IonIcon,
    IonModal,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>More</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <!-- Profile Card -->
      <ion-card>
        <ion-card-content>
          <div style="display:flex;align-items:center;gap:12px">
            <ion-icon name="person-outline" style="font-size:28px;color:#800020"></ion-icon>
            <div>
              <h2 style="margin:0;font-size:17px;font-weight:700">
                {{ auth.currentUser()?.fullName || 'Studio User' }}
              </h2>
              <p style="margin:2px 0 0;font-size:12px;color:#584141">
                {{ auth.currentUser()?.studioName || auth.userRole() }}
              </p>
            </div>
          </div>
        </ion-card-content>
      </ion-card>

      <!-- Super Admin Section -->
      @if (auth.isSuperAdmin()) {
        <ion-card>
          <ion-card-header>
            <ion-card-title style="font-size:16px">
              <ion-icon name="shield-checkmark-outline" style="vertical-align:middle;color:#800020"></ion-icon>
              Super Admin — Photographers
            </ion-card-title>
          </ion-card-header>
          <ion-card-content>
            @if (overview(); as o) {
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;text-align:center">
                <div><div style="font-size:11px;color:#584141">Studios</div><strong style="color:#800020">{{ o.photographers }}</strong></div>
                <div><div style="font-size:11px;color:#584141">Events</div><strong>{{ o.events }}</strong></div>
                <div><div style="font-size:11px;color:#584141">Photos</div><strong>{{ o.photos }}</strong></div>
              </div>
            }

            @for (pg of photographers(); track pg.id) {
              <div
                (click)="openPhotographer(pg)"
                style="padding:10px 0;border-bottom:1px solid #e6dcdd;display:flex;justify-content:space-between;align-items:center"
              >
                <div>
                  <div style="font-weight:600;color:#800020">{{ pg.studioName || pg.fullName }}</div>
                  <div style="font-size:12px;color:#584141">
                    {{ pg.clientCount }} clients · {{ pg.eventCount }} events · {{ pg.shootCount }} galleries
                  </div>
                </div>
                <ion-button size="small" fill="outline">View</ion-button>
              </div>
            }
          </ion-card-content>
        </ion-card>
      }

      <!-- Server URL Setting -->
      <ion-card>
        <ion-card-header>
          <ion-card-title style="font-size:16px">API Server</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <ion-item lines="full">
            <ion-input
              label="Backend URL"
              labelPlacement="stacked"
              [(ngModel)]="serverUrl"
              placeholder="http://10.0.2.2:3000/api/v1"
            ></ion-input>
          </ion-item>
          <ion-button expand="block" fill="outline" class="ion-margin-top" (click)="saveServer()">
            Save Server URL
          </ion-button>
          @if (notice()) {
            <div class="ea-alert ea-alert--success" style="margin:10px 0 0">{{ notice() }}</div>
          }
        </ion-card-content>
      </ion-card>

      <div style="padding:12px 16px 24px">
        <ion-button expand="block" color="danger" fill="outline" (click)="signOut()">
          <ion-icon name="log-out-outline" slot="start"></ion-icon>
          Sign Out
        </ion-button>
      </div>

      <!-- Photographer Details Modal -->
      <ion-modal [isOpen]="selectedPg() !== null" (didDismiss)="selectedPg.set(null)">
        <ng-template>
          <ion-header>
            <ion-toolbar>
              <ion-title>{{ selectedPg()?.studioName || selectedPg()?.fullName }}</ion-title>
              <ion-buttons slot="end">
                <ion-button (click)="selectedPg.set(null)">Close</ion-button>
              </ion-buttons>
            </ion-toolbar>
            <ion-toolbar>
              <ion-segment [value]="detailTab()" (ionChange)="detailTab.set($any($event.detail.value))">
                <ion-segment-button value="events"><ion-label>Events</ion-label></ion-segment-button>
                <ion-segment-button value="clients"><ion-label>Clients</ion-label></ion-segment-button>
                <ion-segment-button value="galleries"><ion-label>Galleries</ion-label></ion-segment-button>
              </ion-segment>
            </ion-toolbar>
          </ion-header>
          <ion-content class="ion-padding">
            @if (loadingDetails()) {
              <div class="ea-empty"><ion-spinner name="crescent" color="primary"></ion-spinner></div>
            } @else if (details(); as d) {
              @if (detailTab() === 'events') {
                @for (ev of d.events; track ev.id) {
                  <ion-card style="margin:0 0 10px">
                    <ion-card-content>
                      <strong>{{ ev.eventName }}</strong>
                      <div style="font-size:12px;color:#584141">
                        {{ ev.clientName || '—' }} · {{ ev.eventDate | date: 'mediumDate' : 'UTC' }} · ₹{{ ev.feeAmount }}
                      </div>
                    </ion-card-content>
                  </ion-card>
                } @empty {
                  <div class="ea-empty">No events yet.</div>
                }
              } @else if (detailTab() === 'clients') {
                @for (c of d.clients; track c.id) {
                  <ion-card style="margin:0 0 10px">
                    <ion-card-content>
                      <strong>{{ c.name }}</strong>
                      <div style="font-size:12px;color:#584141">{{ c.phoneNumber || c.email || '—' }}</div>
                    </ion-card-content>
                  </ion-card>
                } @empty {
                  <div class="ea-empty">No clients yet.</div>
                }
              } @else {
                @for (g of d.galleries; track g.id) {
                  <ion-card style="margin:0 0 10px">
                    <ion-card-content>
                      <div style="display:flex;justify-content:space-between;gap:8px">
                        <strong>{{ g.title }}</strong>
                        <span class="ea-badge ea-badge--primary">{{ statusLabel(g.status) }}</span>
                      </div>
                      <div style="font-size:12px;color:#584141;margin-top:4px">
                        {{ g.clientName }} · {{ g.photoCount }} photos · Limit {{ g.selectionLimit }}
                      </div>
                    </ion-card-content>
                  </ion-card>
                } @empty {
                  <div class="ea-empty">No galleries yet.</div>
                }
              }
            }
          </ion-content>
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
})
export class MorePage implements OnInit {
  auth = inject(AuthService);
  private data = inject(DataService);
  private router = inject(Router);

  overview = signal<AdminOverview | null>(null);
  photographers = signal<PhotographerSummary[]>([]);
  selectedPg = signal<PhotographerSummary | null>(null);
  details = signal<PhotographerDetailsResponse | null>(null);
  loadingDetails = signal(false);
  detailTab = signal<'events' | 'clients' | 'galleries'>('events');
  notice = signal('');
  serverUrl = getApiBaseUrl();

  readonly statusLabel = shootStatusLabel;

  ngOnInit() {
    if (this.auth.isSuperAdmin()) {
      this.data.getAdminOverview().subscribe({ next: (o) => this.overview.set(o) });
      this.data.getPhotographers().subscribe({ next: (list) => this.photographers.set(list) });
    }
  }

  openPhotographer(pg: PhotographerSummary) {
    this.selectedPg.set(pg);
    this.details.set(null);
    this.detailTab.set('events');
    this.loadingDetails.set(true);
    this.data.getPhotographerDetails(pg.id).subscribe({
      next: (res) => {
        this.details.set(res);
        this.loadingDetails.set(false);
      },
      error: () => this.loadingDetails.set(false),
    });
  }

  saveServer() {
    setApiBaseUrl(this.serverUrl);
    this.notice.set(`Saved: ${getApiBaseUrl()}`);
    setTimeout(() => this.notice.set(''), 2500);
  }

  signOut() {
    this.auth.logout();
    this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
