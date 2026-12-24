import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { GalleryService, Shoot, ShootStatus } from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import { GalleryFormDrawer } from './gallery-form-drawer/gallery-form-drawer';
import { GalleryFormSubmitPayload } from '../../../core/model/gallery.model';

@Component({
  selector: 'app-gallery-list',
  imports: [CommonModule, FormsModule, RouterModule, GalleryFormDrawer],
  templateUrl: './gallery-list.html',
})
export class GalleryList implements OnInit {
  private galleryService = inject(GalleryService);
  private clientService = inject(ClientService);
  private eventService = inject(EventService);
  private authService = inject(AuthService);
  private router = inject(Router);

  galleries = signal<Shoot[]>([]);
  clients = signal<Client[]>([]);
  allEvents = signal<PhotoEvent[]>([]);
  selectedClient = signal('');
  selectedStatus = signal('');

  isDrawerOpen = signal(false);
  isLoadingMasters = signal(false);
  isSavingGallery = signal(false);
  formError = signal('');

  isLoading = signal(true);
  error = signal('');
  copiedMessage = signal('');

  readonly clientNames = computed(() =>
    Array.from(
      new Set(
        this.galleries()
          .map((g) => g.clientName?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ).sort((a, b) => a.localeCompare(b)),
  );

  readonly filteredGalleries = computed(() => {
    const client = this.selectedClient();
    const status = this.selectedStatus();
    return this.galleries().filter((g) => {
      if (client && g.clientName !== client) return false;
      if (status && g.status !== status) return false;
      return true;
    });
  });

  private readonly baseUrl = 'http://localhost:4200/#/client/';

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.fetchGalleries();
  }

  fetchGalleries() {
    this.isLoading.set(true);
    this.error.set('');
    this.galleryService.getShoots().subscribe({
      next: (data) => {
        this.galleries.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
        this.error.set(err.error?.error || 'Failed to load shoots');
        this.isLoading.set(false);
      },
    });
  }

  openCreateDrawer() {
    this.formError.set('');
    this.isDrawerOpen.set(true);
    this.loadMasters();
  }

  closeDrawer() {
    this.isDrawerOpen.set(false);
    this.formError.set('');
  }

  private loadMasters() {
    this.isLoadingMasters.set(true);
    this.clientService.getClients().subscribe({
      next: (clients) => {
        this.clients.set(clients);
        this.eventService.getEvents().subscribe({
          next: (events) => {
            this.allEvents.set(events);
            this.isLoadingMasters.set(false);
          },
          error: (err) => {
            if (err.status === 401) {
              this.authService.logout();
              this.router.navigate(['/login']);
              return;
            }
            this.formError.set(err.error?.error || 'Failed to load events');
            this.isLoadingMasters.set(false);
          },
        });
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.formError.set(err.error?.error || 'Failed to load clients');
        this.isLoadingMasters.set(false);
      },
    });
  }

  handleCreateGallery(payload: GalleryFormSubmitPayload) {
    this.isSavingGallery.set(true);
    this.formError.set('');

    this.galleryService.createShoot(payload).subscribe({
      next: (created) => {
        this.galleries.update((list) => [created, ...list]);
        this.isSavingGallery.set(false);
        this.closeDrawer();
        this.copiedMessage.set(`Gallery "${created.title}" created.`);
        setTimeout(() => this.copiedMessage.set(''), 3000);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        const detail = err.error?.details?.[0]?.message;
        this.formError.set(detail || err.error?.error || 'Failed to create gallery');
        this.isSavingGallery.set(false);
      },
    });
  }

  publishShoot(shoot: Shoot) {
    this.galleryService.updateShootStatus(shoot.id, 'SELECTION_OPEN').subscribe({
      next: () => this.updateLocalStatus(shoot.id, 'SELECTION_OPEN'),
      error: (err) => this.error.set(err.error?.error || 'Failed to open shoot for selection'),
    });
  }

  markPaid(shoot: Shoot) {
    this.galleryService.updateShootStatus(shoot.id, 'PAID').subscribe({
      next: () => this.updateLocalStatus(shoot.id, 'PAID'),
      error: (err) => this.error.set(err.error?.error || 'Failed to mark shoot as paid'),
    });
  }

  private updateLocalStatus(shootId: string, status: ShootStatus) {
    this.galleries.update((list) =>
      list.map((item) => (item.id === shootId ? { ...item, status } : item)),
    );
  }

  copyLink(shareToken?: string) {
    if (!shareToken) {
      this.error.set('Share token is unavailable for this shoot.');
      return;
    }
    const url = `${this.baseUrl}${shareToken}`;
    navigator.clipboard?.writeText(url).then(() => {
      this.copiedMessage.set('Share link copied to clipboard.');
      setTimeout(() => this.copiedMessage.set(''), 2500);
    });
  }

  statusBadgeClass(status: ShootStatus): string {
    switch (status) {
      case 'PAID':
      case 'SELECTION_SUBMITTED':
      case 'APPROVED':
        return 'ea-badge ea-badge--success';
      case 'SELECTION_OPEN':
        return 'ea-badge ea-badge--primary';
      default:
        return 'ea-badge ea-badge--neutral';
    }
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
