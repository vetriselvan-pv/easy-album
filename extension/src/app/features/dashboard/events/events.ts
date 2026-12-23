import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import {
  EVENT_SERVICE_OPTIONS,
  EventService,
  EventServiceType,
  PhotoEvent,
} from '../../../core/services/event.service';

@Component({
  selector: 'app-events',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './events.html',
})
export class Events implements OnInit {
  private eventService = inject(EventService);
  private clientService = inject(ClientService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly serviceOptions = EVENT_SERVICE_OPTIONS;
  readonly todayDate = new Date().toISOString().slice(0, 10);

  events = signal<PhotoEvent[]>([]);
  clients = signal<Client[]>([]);
  selectedServices = signal<Set<EventServiceType>>(new Set());
  editingEventId = signal<string | null>(null);

  isLoading = signal(true);
  isSaving = signal(false);
  sharingEventId = signal<string | null>(null);
  lastJoinLink = signal<{ eventId: string; url: string; requiresPhoneMatch: boolean } | null>(null);
  error = signal('');
  successMessage = signal('');

  // Quick-add Client Master drawer inside the event form
  showQuickClientForm = signal(false);
  isSavingClient = signal(false);
  quickClientError = signal('');

  eventForm = this.fb.group({
    clientId: ['', Validators.required],
    eventName: ['', [Validators.maxLength(160)]],
    eventDate: [this.todayDate, Validators.required],
    eventContact: ['', [Validators.required, Validators.maxLength(120)]],
    alternatePhone: ['', [Validators.maxLength(30)]],
    feeAmount: [0, [Validators.min(0)]],
    eventLocation: ['', [Validators.required, Validators.maxLength(200)]],
    notes: ['', [Validators.maxLength(2000)]],
  });

  quickClientForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    phoneNumber: ['', [Validators.maxLength(30)]],
    address: ['', [Validators.maxLength(300)]],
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

  onClientSelected(event: Event) {
    if (this.editingEventId()) return;
    const clientId = (event.target as HTMLSelectElement).value;
    const selected = this.clients().find((client) => client.id === clientId);
    this.eventForm.controls.eventContact.setValue(selected?.phoneNumber ?? '');
  }

  toggleService(service: EventServiceType, event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedServices.update((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(service);
      } else {
        next.delete(service);
      }
      return next;
    });
  }

  isServiceSelected(service: EventServiceType): boolean {
    return this.selectedServices().has(service);
  }

  serviceLabel(service: EventServiceType): string {
    return this.serviceOptions.find((option) => option.value === service)?.label ?? service;
  }

  toggleQuickClientForm() {
    this.showQuickClientForm.update((open) => !open);
    this.quickClientError.set('');
  }

  saveQuickClient() {
    this.quickClientForm.markAllAsTouched();
    if (this.quickClientForm.invalid || this.isSavingClient()) return;

    this.isSavingClient.set(true);
    this.quickClientError.set('');

    this.clientService
      .createClient({
        name: (this.quickClientForm.value.name ?? '').trim(),
        phoneNumber: (this.quickClientForm.value.phoneNumber ?? '').trim() || undefined,
        address: (this.quickClientForm.value.address ?? '').trim() || undefined,
      })
      .subscribe({
        next: (client) => {
          this.clients.update((list) =>
            [...list, client].sort((a, b) => a.name.localeCompare(b.name)),
          );
          this.eventForm.controls.clientId.setValue(client.id);
          if (!this.eventForm.controls.eventContact.value && client.phoneNumber) {
            this.eventForm.controls.eventContact.setValue(client.phoneNumber);
          }
          this.quickClientForm.reset({ name: '', phoneNumber: '', address: '' });
          this.showQuickClientForm.set(false);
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

  onSubmit() {
    this.eventForm.markAllAsTouched();
    if (this.eventForm.invalid || this.isSaving()) return;

    this.isSaving.set(true);
    this.error.set('');
    this.successMessage.set('');

    const formValue = this.eventForm.value;
    const eventDateIso = new Date(`${formValue.eventDate}T00:00:00.000Z`).toISOString();
    const services = Array.from(this.selectedServices());

    const editingId = this.editingEventId();
    const feeAmount = Math.max(0, Number(formValue.feeAmount ?? 0) || 0);
    const request$ = editingId
      ? this.eventService.updateEvent(editingId, {
          clientId: formValue.clientId ?? '',
          eventName: (formValue.eventName ?? '').trim(),
          eventDate: eventDateIso,
          eventContact: (formValue.eventContact ?? '').trim(),
          alternatePhone: (formValue.alternatePhone ?? '').trim(),
          feeAmount,
          eventLocation: (formValue.eventLocation ?? '').trim(),
          services,
          notes: (formValue.notes ?? '').trim(),
        })
      : this.eventService.createEvent({
          clientId: formValue.clientId ?? '',
          eventName: (formValue.eventName ?? '').trim() || undefined,
          eventDate: eventDateIso,
          eventContact: (formValue.eventContact ?? '').trim(),
          alternatePhone: (formValue.alternatePhone ?? '').trim() || undefined,
          feeAmount,
          eventLocation: (formValue.eventLocation ?? '').trim(),
          services,
          notes: (formValue.notes ?? '').trim() || undefined,
        });

    request$.subscribe({
      next: (saved) => {
        if (editingId) {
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
          this.successMessage.set('Event added.');
        }
        this.resetForm();
        this.isSaving.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to save event'));
        this.isSaving.set(false);
      },
    });
  }

  startEdit(eventItem: PhotoEvent) {
    this.editingEventId.set(eventItem.id);
    this.error.set('');
    this.successMessage.set('');
    this.eventForm.setValue({
      clientId: eventItem.clientId,
      eventName: eventItem.eventName ?? '',
      eventDate: eventItem.eventDate.slice(0, 10),
      eventContact: eventItem.eventContact,
      alternatePhone: eventItem.alternatePhone ?? '',
      feeAmount: eventItem.feeAmount ?? 0,
      eventLocation: eventItem.eventLocation,
      notes: eventItem.notes ?? '',
    });
    this.selectedServices.set(new Set(eventItem.services));
  }

  cancelEdit() {
    this.resetForm();
    this.error.set('');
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
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(url).catch(() => {});
        }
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
        if (this.editingEventId() === eventItem.id) {
          this.resetForm();
        }
        this.successMessage.set('Event deleted.');
      },
      error: (err) => this.handleError(err, 'Failed to delete event'),
    });
  }

  private resetForm() {
    this.editingEventId.set(null);
    this.selectedServices.set(new Set());
    this.eventForm.reset({
      clientId: '',
      eventName: '',
      eventDate: this.todayDate,
      eventContact: '',
      alternatePhone: '',
      feeAmount: 0,
      eventLocation: '',
      notes: '',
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
