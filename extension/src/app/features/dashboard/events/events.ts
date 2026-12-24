import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import { EventCard, EventJoinLinkState } from './event-card/event-card';
import { EventFormDrawer } from './event-form-drawer/event-form-drawer';
import { EventFormSubmitPayload } from '../../../core/model/event.model';
import { QuickClientPayload } from '../../../core/model/client.model';

@Component({
  selector: 'app-events',
  imports: [CommonModule, FormsModule, RouterModule, EventCard, EventFormDrawer],
  templateUrl: './events.html',
  styleUrl: './events.scss',
})
export class Events implements OnInit {
  private eventService = inject(EventService);
  private clientService = inject(ClientService);
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly events = signal<PhotoEvent[]>([]);
  readonly clients = signal<Client[]>([]);
  readonly searchQuery = signal('');

  readonly isDrawerOpen = signal(false);
  readonly editingEvent = signal<PhotoEvent | null>(null);
  readonly newlyAddedClient = signal<Client | null>(null);

  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly isSavingClient = signal(false);
  readonly sharingEventId = signal<string | null>(null);
  readonly lastJoinLink = signal<EventJoinLinkState | null>(null);

  readonly error = signal('');
  readonly formError = signal('');
  readonly quickClientError = signal('');
  readonly successMessage = signal('');

  readonly filteredEvents = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const list = this.events();
    if (!query) return list;

    return list.filter((item) => {
      const haystack = [
        item.id,
        item.eventName,
        item.client?.name,
        item.client?.phoneNumber,
        item.eventContact,
        item.alternatePhone,
        item.eventLocation,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  });

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.loadData();
  }

  loadData() {
    this.isLoading.set(true);
    this.error.set('');

    this.clientService.getClients().subscribe({
      next: (clients) => {
        this.clients.set(clients);
        this.loadEvents();
      },
      error: (err) => this.handleError(err, 'Failed to load clients'),
    });
  }

  private loadEvents() {
    this.eventService.getEvents().subscribe({
      next: (events) => {
        this.events.set(events);
        this.isLoading.set(false);
      },
      error: (err) => this.handleError(err, 'Failed to load events'),
    });
  }

  openCreateDrawer() {
    this.editingEvent.set(null);
    this.formError.set('');
    this.quickClientError.set('');
    this.isDrawerOpen.set(true);
  }

  openEditDrawer(eventItem: PhotoEvent) {
    this.editingEvent.set(eventItem);
    this.formError.set('');
    this.quickClientError.set('');
    this.isDrawerOpen.set(true);
  }

  closeDrawer() {
    this.isDrawerOpen.set(false);
    this.editingEvent.set(null);
    this.formError.set('');
    this.quickClientError.set('');
  }

  handleSaveQuickClient(payload: QuickClientPayload) {
    this.isSavingClient.set(true);
    this.quickClientError.set('');

    this.clientService.createClient(payload).subscribe({
      next: (client) => {
        this.clients.update((list) =>
          [...list, client].sort((a, b) => a.name.localeCompare(b.name)),
        );
        this.newlyAddedClient.set(client);
        this.isSavingClient.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.quickClientError.set(this.extractError(err, 'Failed to add client'));
        this.isSavingClient.set(false);
      },
    });
  }

  handleSaveEvent(payload: EventFormSubmitPayload) {
    this.isSaving.set(true);
    this.formError.set('');
    this.successMessage.set('');

    const eventDateIso = new Date(`${payload.eventDate}T00:00:00.000Z`).toISOString();
    const request$ = payload.editingEventId
      ? this.eventService.updateEvent(payload.editingEventId, {
          clientId: payload.clientId,
          eventName: payload.eventName,
          eventDate: eventDateIso,
          eventContact: payload.eventContact,
          alternatePhone: payload.alternatePhone,
          feeAmount: payload.feeAmount,
          eventLocation: payload.eventLocation,
          services: payload.services,
          notes: payload.notes,
        })
      : this.eventService.createEvent({
          clientId: payload.clientId,
          eventName: payload.eventName || undefined,
          eventDate: eventDateIso,
          eventContact: payload.eventContact,
          alternatePhone: payload.alternatePhone || undefined,
          feeAmount: payload.feeAmount,
          eventLocation: payload.eventLocation,
          services: payload.services,
          notes: payload.notes || undefined,
        });

    request$.subscribe({
      next: (saved) => {
        if (payload.editingEventId) {
          this.events.update((list) =>
            list
              .map((item) => (item.id === saved.id ? saved : item))
              .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
          );
          this.successMessage.set('Event updated.');
        } else {
          this.events.update((list) =>
            [...list, saved].sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
          );
          this.successMessage.set('Event created.');
        }
        this.isSaving.set(false);
        this.closeDrawer();
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.formError.set(this.extractError(err, 'Failed to save event'));
        this.isSaving.set(false);
      },
    });
  }

  shareJoinLink(eventItem: PhotoEvent) {
    this.sharingEventId.set(eventItem.id);
    this.error.set('');
    this.successMessage.set('');

    this.eventService.generateJoinLink(eventItem.id).subscribe({
      next: (res) => {
        const url = `${window.location.origin}${res.joinPath}`;
        this.lastJoinLink.set({
          eventId: eventItem.id,
          url,
          requiresPhoneMatch: res.requiresPhoneMatch,
        });
        this.sharingEventId.set(null);
        navigator.clipboard?.writeText(url).catch(() => {});
        this.successMessage.set(`Join link generated for ${eventItem.eventName || 'event'}.`);
      },
      error: (err) => {
        this.sharingEventId.set(null);
        this.handleError(err, 'Failed to generate event join link');
      },
    });
  }

  copyJoinUrl(url: string) {
    navigator.clipboard?.writeText(url).then(() => {
      this.successMessage.set('Event join link copied to clipboard.');
    });
  }

  copyEventId(id: string) {
    navigator.clipboard?.writeText(id).then(() => {
      this.successMessage.set('Event ID copied to clipboard.');
    });
  }

  deleteEvent(eventItem: PhotoEvent) {
    this.error.set('');
    this.successMessage.set('');
    this.eventService.deleteEvent(eventItem.id).subscribe({
      next: () => {
        this.events.update((list) => list.filter((item) => item.id !== eventItem.id));
        if (this.editingEvent()?.id === eventItem.id) {
          this.closeDrawer();
        }
        this.successMessage.set('Event deleted.');
      },
      error: (err) => this.handleError(err, 'Failed to delete event'),
    });
  }

  private handleError(err: unknown, fallback: string) {
    const status = (err as { status?: number })?.status;
    if (status === 401) {
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.error.set(this.extractError(err, fallback));
    this.isLoading.set(false);
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { error?: string; details?: { message?: string }[] } };
    return httpErr?.error?.details?.[0]?.message || httpErr?.error?.error || fallback;
  }
}
