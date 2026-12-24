import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  FormField,
  disabled,
  form,
  max,
  min,
  pattern,
  required,
} from '@angular/forms/signals';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import { GalleryService } from '../../../core/services/gallery.service';
import { GalleryFormModel } from '../../../core/model/gallery.model';

@Component({
  selector: 'app-gallery-create',
  imports: [CommonModule, FormField, RouterModule],
  templateUrl: './gallery-create.html',
})
export class GalleryCreate implements OnInit {
  private galleryService = inject(GalleryService);
  private clientService = inject(ClientService);
  private eventService = inject(EventService);
  private authService = inject(AuthService);
  private router = inject(Router);

  private defaultExpiry(): string {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  }

  clients = signal<Client[]>([]);
  allEvents = signal<PhotoEvent[]>([]);
  isLoadingMasters = signal(true);
  isLoading = signal(false);
  error = signal('');

  readonly createModel = signal<GalleryFormModel>({
    clientId: '',
    eventId: '',
    pin: '',
    selectionLimit: 50,
    expiresAt: this.defaultExpiry(),
  });

  readonly createForm = form(this.createModel, (p) => {
    required(p.clientId);
    required(p.eventId);
    disabled(p.eventId, ({ valueOf }) => !valueOf(p.clientId));
    required(p.pin);
    pattern(p.pin, /^\d{4,12}$/);
    required(p.selectionLimit);
    min(p.selectionLimit, 1);
    max(p.selectionLimit, 1000);
    required(p.expiresAt);
  });

  readonly selectedClientId = computed(() => this.createModel().clientId);

  filteredEvents = computed(() => {
    const clientId = this.selectedClientId();
    if (!clientId) return [];
    return this.allEvents().filter((event) => event.clientId === clientId);
  });

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.loadMasters();
  }

  private loadMasters() {
    this.isLoadingMasters.set(true);
    this.error.set('');

    this.clientService.getClients().subscribe({
      next: (clients) => {
        this.clients.set(clients);
        this.eventService.getEvents().subscribe({
          next: (events) => {
            this.allEvents.set(events);
            this.isLoadingMasters.set(false);
          },
          error: (err) => this.handleMasterError(err, 'Failed to load events'),
        });
      },
      error: (err) => this.handleMasterError(err, 'Failed to load clients'),
    });
  }

  onClientChange() {
    const clientId = this.createModel().clientId;
    const currentEventId = this.createModel().eventId;
    const stillValid = this.allEvents().some(
      (event) => event.id === currentEventId && event.clientId === clientId,
    );
    if (!stillValid) {
      this.createModel.update((curr) => ({ ...curr, eventId: '' }));
    }
  }

  eventOptionLabel(event: PhotoEvent): string {
    const name = event.eventName || 'Event';
    const date = event.eventDate.slice(0, 10);
    return `${name} — ${date}`;
  }

  onSubmit(event?: Event) {
    event?.preventDefault();
    this.createForm().markAsTouched();
    if (this.createForm().invalid() || this.isLoading()) return;

    const formValue = this.createModel();
    const selectedClient = this.clients().find((c) => c.id === formValue.clientId);
    const selectedEvent = this.allEvents().find((e) => e.id === formValue.eventId);
    if (!selectedClient || !selectedEvent) {
      this.error.set('Please select a valid client and event.');
      return;
    }

    this.isLoading.set(true);
    this.error.set('');

    const expiryDate = new Date(`${formValue.expiresAt}T23:59:59.999Z`);
    const title = selectedEvent.eventName || `${selectedClient.name} (${selectedEvent.eventDate.slice(0, 10)})`;

    this.galleryService
      .createShoot({
        clientId: selectedClient.id,
        eventId: selectedEvent.id,
        clientName: selectedClient.name,
        title,
        pin: formValue.pin.trim(),
        selectionLimit: Number(formValue.selectionLimit ?? 50),
        expiresAt: expiryDate.toISOString(),
      })
      .subscribe({
        next: () => {
          this.isLoading.set(false);
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          if (err.status === 401) {
            this.authService.logout();
            this.router.navigate(['/login']);
            return;
          }
          this.isLoading.set(false);
          const detail = err.error?.details?.[0]?.message;
          this.error.set(detail || err.error?.error || 'Failed to create gallery');
        },
      });
  }

  private handleMasterError(err: unknown, fallback: string) {
    const httpErr = err as { status?: number; error?: { error?: string } };
    if (httpErr.status === 401) {
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.error.set(httpErr.error?.error || fallback);
    this.isLoadingMasters.set(false);
  }
}
