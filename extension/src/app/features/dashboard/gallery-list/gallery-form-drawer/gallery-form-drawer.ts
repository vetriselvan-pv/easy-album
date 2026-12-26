import { Component, computed, effect, input, output, signal } from '@angular/core';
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
import { RouterModule } from '@angular/router';
import { Client } from '../../../../core/services/client.service';
import { PhotoEvent } from '../../../../core/services/event.service';
import {
  GalleryFormModel,
  GalleryFormSubmitPayload,
  GalleryUpdateSubmitPayload,
} from '../../../../core/model/gallery.model';
import { Shoot } from '../../../../core/services/gallery.service';
import { Drawer } from '../../../../shared/ui/drawer/drawer';

@Component({
  selector: 'app-gallery-form-drawer',
  imports: [CommonModule, FormField, RouterModule, Drawer],
  templateUrl: './gallery-form-drawer.html',
  styleUrl: './gallery-form-drawer.scss',
})
export class GalleryFormDrawer {
  readonly open = input<boolean>(false);
  readonly clients = input<Client[]>([]);
  readonly events = input<PhotoEvent[]>([]);
  readonly editingGallery = input<Shoot | null>(null);
  readonly initialClientId = input<string>('');
  readonly initialEventId = input<string>('');
  readonly isLoadingMasters = input<boolean>(false);
  readonly isSaving = input<boolean>(false);
  readonly error = input<string>('');

  readonly closed = output<void>();
  readonly saveGallery = output<GalleryFormSubmitPayload>();
  readonly updateGallery = output<GalleryUpdateSubmitPayload>();

  readonly isEditMode = computed(() => Boolean(this.editingGallery()));

  private wasOpen = false;
  private prefilledForOpen = false;

  readonly createModel = signal<GalleryFormModel>({
    clientId: '',
    eventId: '',
    pin: '',
    selectionLimit: 50,
    expiresAt: this.defaultExpiry(),
  });

  readonly createForm = form(this.createModel, (p) => {
    required(p.clientId, { when: () => !this.editingGallery() });
    required(p.eventId, { when: () => !this.editingGallery() });
    disabled(p.clientId, { when: () => Boolean(this.editingGallery()) });
    disabled(p.eventId, {
      when: ({ valueOf }) => Boolean(this.editingGallery()) || !valueOf(p.clientId),
    });
    required(p.pin, { when: () => !this.editingGallery() });
    pattern(p.pin, ({ value }) =>
      !this.editingGallery() || value()?.trim() ? /^\d{4,12}$/ : undefined,
    );
    required(p.selectionLimit);
    min(p.selectionLimit, 1);
    max(p.selectionLimit, 1000);
    required(p.expiresAt);
  });

  readonly selectedClientId = computed(() => this.createModel().clientId);

  readonly filteredEvents = computed(() => {
    const clientId = this.selectedClientId();
    if (!clientId) return [];
    return this.events().filter((event) => event.clientId === clientId);
  });

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (!isOpen) {
        this.wasOpen = false;
        this.prefilledForOpen = false;
        return;
      }

      const editing = this.editingGallery();
      const loading = this.isLoadingMasters();
      const initialClientId = this.initialClientId();
      const initialEventId = this.initialEventId();

      if (!this.wasOpen) {
        this.wasOpen = true;
        this.createForm().reset({
          clientId: '',
          eventId: '',
          pin: '',
          selectionLimit: editing?.selectionLimit ?? 50,
          expiresAt: editing?.expiresAt ? editing.expiresAt.slice(0, 10) : this.defaultExpiry(),
        });
      }

      if (loading || this.prefilledForOpen) return;

      this.prefilledForOpen = true;
      const targetClientId = editing?.clientId || initialClientId;
      const targetEventId = editing?.eventId || initialEventId;
      const validClientId = this.clients().some((c) => c.id === targetClientId)
        ? targetClientId
        : '';
      const validEventId =
        validClientId &&
        this.events().some((e) => e.id === targetEventId && e.clientId === validClientId)
          ? targetEventId
          : '';

      if (editing) {
        this.createForm().reset({
          clientId: validClientId,
          eventId: validEventId,
          pin: '',
          selectionLimit: editing.selectionLimit ?? 50,
          expiresAt: editing.expiresAt ? editing.expiresAt.slice(0, 10) : this.defaultExpiry(),
        });
      } else if (validClientId || validEventId) {
        this.createForm().reset({
          clientId: validClientId,
          eventId: validEventId,
          pin: '',
          selectionLimit: 50,
          expiresAt: this.defaultExpiry(),
        });
      }
    });
  }

  private defaultExpiry(): string {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  }

  onClientChange() {
    const clientId = this.createModel().clientId;
    const currentEventId = this.createModel().eventId;
    const stillValid = this.events().some(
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
    if (this.createForm().invalid() || this.isSaving()) return;

    const editing = this.editingGallery();
    const value = this.createModel();
    const expiryDate = new Date(`${value.expiresAt}T23:59:59.999Z`);

    if (editing) {
      const trimmedPin = value.pin.trim();
      this.updateGallery.emit({
        shootId: editing.id,
        pin: trimmedPin || undefined,
        selectionLimit: Number(value.selectionLimit ?? editing.selectionLimit ?? 50),
        expiresAt: expiryDate.toISOString(),
      });
      return;
    }

    const selectedClient = this.clients().find((c) => c.id === value.clientId);
    const selectedEvent = this.events().find((e) => e.id === value.eventId);
    if (!selectedClient || !selectedEvent) return;

    const title =
      selectedEvent.eventName || `${selectedClient.name} (${selectedEvent.eventDate.slice(0, 10)})`;

    this.saveGallery.emit({
      clientId: selectedClient.id,
      eventId: selectedEvent.id,
      clientName: selectedClient.name,
      title,
      pin: value.pin.trim(),
      selectionLimit: Number(value.selectionLimit ?? 50),
      expiresAt: expiryDate.toISOString(),
    });
  }
}
