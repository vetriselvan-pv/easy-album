import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonCard,
  IonCardContent,
  IonContent,
  IonHeader,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import { ClientItem, DataService } from '../../core/data.service';

@Component({
  selector: 'app-clients',
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonSearchbar,
    IonRefresher,
    IonRefresherContent,
    IonCard,
    IonCardContent,
    IonSpinner,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Clients</ion-title>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          placeholder="Search name or mobile"
          (ionInput)="query.set($event.detail.value ?? '')"
        ></ion-searchbar>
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
      } @else if (filtered().length === 0) {
        <div class="ea-empty">No clients found.</div>
      } @else {
        @for (client of filtered(); track client.id) {
          <ion-card>
            <ion-card-content>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <h2 style="margin:0;font-size:16px;font-weight:600">{{ client.name }}</h2>
                  @if (client.phoneNumber) {
                    <a
                      [href]="'tel:' + client.phoneNumber"
                      class="ea-mono"
                      style="display:inline-block;margin-top:4px;font-size:13px;color:#800020;text-decoration:none"
                    >
                      {{ client.phoneNumber }}
                    </a>
                  }
                  @if (client.address) {
                    <p style="margin:4px 0 0;font-size:12px;color:#584141">{{ client.address }}</p>
                  }
                </div>
                <span
                  class="ea-badge"
                  [class.ea-badge--success]="client.loginEnabled"
                  [class.ea-badge--neutral]="!client.loginEnabled"
                >
                  {{ client.loginEnabled ? 'Active' : 'Pending' }}
                </span>
              </div>
            </ion-card-content>
          </ion-card>
        }
      }
    </ion-content>
  `,
})
export class ClientsPage implements OnInit {
  private data = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  clients = signal<ClientItem[]>([]);
  query = signal('');
  loading = signal(true);
  error = signal('');

  filtered = computed(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.clients();
    return this.clients().filter((c) =>
      [c.name, c.phoneNumber, c.email, c.address].filter(Boolean).join(' ').toLowerCase().includes(q),
    );
  });

  ngOnInit() {
    this.load();
  }

  load(event?: CustomEvent) {
    this.error.set('');
    this.data.getClients().subscribe({
      next: (list) => {
        this.clients.set(list);
        this.loading.set(false);
        event?.detail?.complete?.();
      },
      error: (err) => {
        if (err.status === 401) {
          this.auth.logout();
          this.router.navigateByUrl('/login', { replaceUrl: true });
          return;
        }
        this.error.set(err.error?.error || 'Failed to load clients.');
        this.loading.set(false);
        event?.detail?.complete?.();
      },
    });
  }
}
