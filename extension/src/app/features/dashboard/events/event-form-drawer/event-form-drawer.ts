import { Component, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Client } from '../../../../core/services/client.service';
import {
  EVENT_SERVICE_OPTIONS,
  EventServiceType,
  PhotoEvent,
} from '../../../../core/services/event.service';
import { Drawer } from '../../../../shared/ui/drawer/drawer';

export interface EventFormSubmitPayload {
  editingEventId: string | null;
  clientId: string;
  eventName: string;
  eventDate: string;
  eventContact: string;
  alternatePhone: string;
  feeAmount: number;
  eventLocation: string;
  services: EventServiceType[];
  notes: string;
}

export interface QuickClientPayload {
  name: string;
  phoneNumber?: string;
  address?: string;
}

@Component({
  selector: 'app-event-form-drawer',
  imports: [CommonModule, ReactiveFormsModule, Drawer],
  templateUrl: './event-form-drawer.html',
  styleUrl: './event-form-drawer.scss',
})
export class EventFormDrawer {
  private fb = inject(FormBuilder);

  readonly serviceOptions = EVENT_SERVICE_OPTIONS;
  readonly todayDate = new Date().toISOString().slice(0, 10);

  readonly open = input<boolean>(false);
  readonly clients = input<Client[]>([]);
  readonly editingEvent = input<PhotoEvent | null>(null);
  readonly newlyAddedClient = input<Client | null>(null);
  readonly isSaving = input<boolean>(false);
  readonly isSavingClient = input<boolean>(false);
  readonly error = input<string>('');
  readonly quickClientError = input<string>('');

  readonly closed = output<void>();
  readonly saveEvent = output<EventFormSubmitPayload>();
  readonly saveQuickClient = output<QuickClientPayload>();

  readonly selectedServices = signal<Set<EventServiceType>>(new Set());
  readonly showQuickClientForm = signal(false);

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

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const item = this.editingEvent();
      if (item) {
        this.eventForm.setValue({
          clientId: item.clientId,
          eventName: item.eventName ?? '',
          eventDate: item.eventDate.slice(0, 10),
          eventContact: item.eventContact,
          alternatePhone: item.alternatePhone ?? '',
          feeAmount: item.feeAmount ?? 0,
          eventLocation: item.eventLocation,
          notes: item.notes ?? '',
        });
        this.selectedServices.set(new Set(item.services));
      } else {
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
        this.selectedServices.set(new Set());
      }
      this.showQuickClientForm.set(false);
    });

    effect(() => {
      const added = this.newlyAddedClient();
      if (!added) return;
      this.eventForm.controls.clientId.setValue(added.id);
      if (!this.eventForm.controls.eventContact.value && added.phoneNumber) {
        this.eventForm.controls.eventContact.setValue(added.phoneNumber);
      }
      this.quickClientForm.reset({ name: '', phoneNumber: '', address: '' });
      this.showQuickClientForm.set(false);
    });
  }

  onClientSelected(event: Event) {
    if (this.editingEvent()) return;
    const clientId = (event.target as HTMLSelectElement).value;
    const selected = this.clients().find((c) => c.id === clientId);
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

  toggleQuickClientForm() {
    this.showQuickClientForm.update((open) => !open);
  }

  onSubmitQuickClient() {
    this.quickClientForm.markAllAsTouched();
    if (this.quickClientForm.invalid || this.isSavingClient()) return;

    this.saveQuickClient.emit({
      name: (this.quickClientForm.value.name ?? '').trim(),
      phoneNumber: (this.quickClientForm.value.phoneNumber ?? '').trim() || undefined,
      address: (this.quickClientForm.value.address ?? '').trim() || undefined,
    });
  }

  onSubmit() {
    this.eventForm.markAllAsTouched();
    if (this.eventForm.invalid || this.isSaving()) return;

    const value = this.eventForm.value;
    this.saveEvent.emit({
      editingEventId: this.editingEvent()?.id ?? null,
      clientId: value.clientId ?? '',
      eventName: (value.eventName ?? '').trim(),
      eventDate: value.eventDate ?? this.todayDate,
      eventContact: (value.eventContact ?? '').trim(),
      alternatePhone: (value.alternatePhone ?? '').trim(),
      feeAmount: Math.max(0, Number(value.feeAmount ?? 0) || 0),
      eventLocation: (value.eventLocation ?? '').trim(),
      services: Array.from(this.selectedServices()),
      notes: (value.notes ?? '').trim(),
    });
  }
}
