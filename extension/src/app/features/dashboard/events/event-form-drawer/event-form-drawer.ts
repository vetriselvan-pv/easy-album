import { Component, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormField, form, maxLength, min, required } from '@angular/forms/signals';
import { Client } from '../../../../core/services/client.service';
import {
  EVENT_SERVICE_OPTIONS,
  EventServiceType,
  PhotoEvent,
} from '../../../../core/services/event.service';
import { EventFormModel, EventFormSubmitPayload } from '../../../../core/model/event.model';
import { QuickClientFormModel, QuickClientPayload } from '../../../../core/model/client.model';
import { Drawer } from '../../../../shared/ui/drawer/drawer';

@Component({
  selector: 'app-event-form-drawer',
  imports: [CommonModule, FormField, Drawer],
  templateUrl: './event-form-drawer.html',
  styleUrl: './event-form-drawer.scss',
})
export class EventFormDrawer {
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

  readonly eventModel = signal<EventFormModel>({
    clientId: '',
    eventName: '',
    eventDate: this.todayDate,
    eventContact: '',
    alternatePhone: '',
    feeAmount: 0,
    eventLocation: '',
    notes: '',
  });

  readonly eventForm = form(this.eventModel, (p) => {
    required(p.clientId);
    maxLength(p.eventName, 160);
    required(p.eventDate);
    required(p.eventContact);
    maxLength(p.eventContact, 120);
    maxLength(p.alternatePhone, 30);
    min(p.feeAmount, 0);
    required(p.eventLocation);
    maxLength(p.eventLocation, 200);
    maxLength(p.notes, 2000);
  });

  readonly quickClientModel = signal<QuickClientFormModel>({
    name: '',
    phoneNumber: '',
    address: '',
  });

  readonly quickClientForm = form(this.quickClientModel, (p) => {
    required(p.name);
    maxLength(p.name, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.address, 300);
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const item = this.editingEvent();
      if (item) {
        this.eventForm().reset({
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
        this.eventForm().reset({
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
      this.eventModel.update((curr) => ({
        ...curr,
        clientId: added.id,
        eventContact: curr.eventContact || added.phoneNumber || '',
      }));
      this.quickClientForm().reset({ name: '', phoneNumber: '', address: '' });
      this.showQuickClientForm.set(false);
    });
  }

  onClientSelected(event: Event) {
    if (this.editingEvent()) return;
    const clientId = (event.target as HTMLSelectElement).value;
    const selected = this.clients().find((c) => c.id === clientId);
    this.eventModel.update((curr) => ({
      ...curr,
      clientId,
      eventContact: selected?.phoneNumber ?? '',
    }));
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
    this.quickClientForm().markAsTouched();
    if (this.quickClientForm().invalid() || this.isSavingClient()) return;

    const value = this.quickClientModel();
    this.saveQuickClient.emit({
      name: value.name.trim(),
      phoneNumber: value.phoneNumber.trim() || undefined,
      address: value.address.trim() || undefined,
    });
  }

  onSubmit(event?: Event) {
    event?.preventDefault();
    this.eventForm().markAsTouched();
    if (this.eventForm().invalid() || this.isSaving()) return;

    const value = this.eventModel();
    this.saveEvent.emit({
      editingEventId: this.editingEvent()?.id ?? null,
      clientId: value.clientId,
      eventName: value.eventName.trim(),
      eventDate: value.eventDate || this.todayDate,
      eventContact: value.eventContact.trim(),
      alternatePhone: value.alternatePhone.trim(),
      feeAmount: Math.max(0, Number(value.feeAmount ?? 0) || 0),
      eventLocation: value.eventLocation.trim(),
      services: Array.from(this.selectedServices()),
      notes: value.notes.trim(),
    });
  }
}
