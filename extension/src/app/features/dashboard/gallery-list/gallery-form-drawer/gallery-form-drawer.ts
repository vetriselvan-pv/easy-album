import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { Client } from '../../../../core/services/client.service';
import { PhotoEvent } from '../../../../core/services/event.service';
import { Drawer } from '../../../../shared/ui/drawer/drawer';

export interface GalleryFormSubmitPayload {
  clientId: string;
  eventId: string;
  clientName: string;
  title: string;
  pin: string;
  selectionLimit: number;
  expiresAt: string;
}

@Component({
  selector: 'app-gallery-form-drawer',
  imports: [CommonModule, ReactiveFormsModule, RouterModule, Drawer],
  templateUrl: './gallery-form-drawer.html',
  styleUrl: './gallery-form-drawer.scss',
})
export class GalleryFormDrawer {
  private fb = inject(FormBuilder);

  readonly open = input<boolean>(false);
  readonly clients = input<Client[]>([]);
  readonly events = input<PhotoEvent[]>([]);
  readonly isLoadingMasters = input<boolean>(false);
  readonly isSaving = input<boolean>(false);
  readonly error = input<string>('');

  readonly closed = output<void>();
  readonly saveGallery = output<GalleryFormSubmitPayload>();

  readonly selectedClientId = signal<string>('');

  readonly filteredEvents = computed(() => {
    const clientId = this.selectedClientId();
    if (!clientId) return [];
    return this.events().filter((event) => event.clientId === clientId);
  });

  createForm = this.fb.group({
    clientId: ['', Validators.required],
    eventId: ['', Validators.required],
    pin: ['', [Validators.required, Validators.pattern(/^\d{4,12}$/)]],
    selectionLimit: [50, [Validators.required, Validators.min(1), Validators.max(1000)]],
    expiresAt: [this.defaultExpiry(), Validators.required],
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.selectedClientId.set('');
      this.createForm.reset({
        clientId: '',
        eventId: '',
        pin: '',
        selectionLimit: 50,
        expiresAt: this.defaultExpiry(),
      });
    });
  }

  private defaultExpiry(): string {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  }

  onClientChange() {
    const clientId = this.createForm.controls.clientId.value ?? '';
    this.selectedClientId.set(clientId);

    const currentEventId = this.createForm.controls.eventId.value ?? '';
    const stillValid = this.events().some(
      (event) => event.id === currentEventId && event.clientId === clientId,
    );
    if (!stillValid) {
      this.createForm.controls.eventId.setValue('');
    }
  }

  eventOptionLabel(event: PhotoEvent): string {
    const name = event.eventName || 'Event';
    const date = event.eventDate.slice(0, 10);
    return `${name} — ${date}`;
  }

  onSubmit() {
    this.createForm.markAllAsTouched();
    if (this.createForm.invalid || this.isSaving()) return;

    const value = this.createForm.value;
    const selectedClient = this.clients().find((c) => c.id === value.clientId);
    const selectedEvent = this.events().find((e) => e.id === value.eventId);
    if (!selectedClient || !selectedEvent) return;

    const expiryDate = new Date(`${value.expiresAt}T23:59:59.999Z`);
    const title =
      selectedEvent.eventName || `${selectedClient.name} (${selectedEvent.eventDate.slice(0, 10)})`;

    this.saveGallery.emit({
      clientId: selectedClient.id,
      eventId: selectedEvent.id,
      clientName: selectedClient.name,
      title,
      pin: (value.pin ?? '').trim(),
      selectionLimit: Number(value.selectionLimit ?? 50),
      expiresAt: expiryDate.toISOString(),
    });
  }
}
