import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, min, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import {
  AlertController,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  MenuController,
  ToastController,
  type RefresherCustomEvent,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  calendarOutline,
  cardOutline,
  checkmarkOutline,
  closeOutline,
  copyOutline,
  imagesOutline,
  menuOutline,
  notificationsOutline,
  searchOutline,
  shareSocialOutline,
} from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import type { ClientRecord, QuickClientFormModel } from '../../core/model/client.model';
import {
  EVENT_SERVICES,
  type EventFormModel,
  type EventRecord,
  type EventService,
} from '../../core/model/event.model';
import { ClientsService } from '../../core/services/clients.service';
import { EventsService } from '../../core/services/events.service';
import { NotificationsService } from '../../core/services/notifications.service';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-events',
  templateUrl: 'events.page.html',
  styleUrls: ['events.page.scss'],
  imports: [
    DatePipe,
    DecimalPipe,
    FormField,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonModal,
    IonRefresher,
    IonRefresherContent,
    IonSpinner,
  ],
})
export class EventsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly eventsApi = inject(EventsService);
  private readonly clientsApi = inject(ClientsService);
  protected readonly notifications = inject(NotificationsService);
  private readonly menuCtrl = inject(MenuController);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly allServices = EVENT_SERVICES;
  protected readonly studioName = computed(
    () => this.auth.user()?.studioName || this.auth.user()?.fullName || 'Easy Album Studio',
  );

  protected readonly events = signal<EventRecord[]>([]);
  protected readonly clients = signal<ClientRecord[]>([]);
  protected readonly searchQuery = signal('');
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  protected readonly filteredEvents = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.events();
    return this.events().filter((ev) => {
      const hay = [
        ev.id,
        ev.eventName ?? '',
        ev.client?.name ?? '',
        ev.eventContact,
        ev.alternatePhone ?? '',
        ev.eventLocation,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  protected readonly countLabel = computed(() => {
    const n = this.filteredEvents().length;
    return `${n} ${n === 1 ? 'event' : 'events'}`;
  });

  // Share / copy feedback states
  protected readonly copiedIdEventId = signal<string | null>(null);
  protected readonly copiedLinkEventId = signal<string | null>(null);
  protected readonly sharingEventId = signal<string | null>(null);

  // Notification modal state
  protected readonly isNotifOpen = signal(false);

  // Add/Edit Event drawer state
  protected readonly isDrawerOpen = signal(false);
  protected readonly editingEventId = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly drawerError = signal('');
  protected readonly selectedServices = signal<EventService[]>(['Camera', 'Candid']);

  protected readonly eventModel = signal<EventFormModel>({
    clientId: '',
    eventName: '',
    eventDate: todayIso(),
    eventContact: '',
    alternatePhone: '',
    feeAmount: 0,
    eventLocation: '',
    notes: '',
  });

  protected readonly eventForm = form(this.eventModel, (p) => {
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

  // Inline Quick-Add Client inside drawer
  protected readonly showQuickClient = signal(false);
  protected readonly isCreatingClient = signal(false);
  protected readonly quickClientError = signal('');
  protected readonly quickClientModel = signal<QuickClientFormModel>({
    name: '',
    phoneNumber: '',
    email: '',
    address: '',
  });
  protected readonly quickClientForm = form(this.quickClientModel, (p) => {
    required(p.name);
    maxLength(p.name, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.email, 254);
    maxLength(p.address, 300);
  });

  constructor() {
    addIcons({
      addOutline,
      calendarOutline,
      cardOutline,
      checkmarkOutline,
      closeOutline,
      copyOutline,
      imagesOutline,
      menuOutline,
      notificationsOutline,
      searchOutline,
      shareSocialOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadData();
  }

  protected async openMenu(): Promise<void> {
    await this.menuCtrl.open('studio-menu');
  }

  protected async openNotifications(): Promise<void> {
    this.isNotifOpen.set(true);
    await this.notifications.refresh();
  }

  protected async markAllNotificationsRead(): Promise<void> {
    try {
      await this.notifications.markAllRead();
    } catch {
      await this.showToast('Could not update notifications.');
    }
  }

  protected async handleRefresh(event: RefresherCustomEvent): Promise<void> {
    await this.loadData(false);
    await event.target.complete();
  }

  protected async loadData(showLoader = true): Promise<void> {
    if (showLoader) this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const [events, clients] = await Promise.all([
        this.eventsApi.list(),
        this.clientsApi.list(),
      ]);
      this.events.set(events);
      this.clients.set(clients);
      void this.notifications.refresh();
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load events.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected shortId(id: string): string {
    return id.length > 8 ? `EVT-${id.slice(-8).toUpperCase()}` : id;
  }

  protected async copyEventId(eventId: string): Promise<void> {
    await this.copyText(eventId);
    this.copiedIdEventId.set(eventId);
    await this.showToast('Event ID copied.');
    setTimeout(() => {
      if (this.copiedIdEventId() === eventId) this.copiedIdEventId.set(null);
    }, 1500);
  }

  protected async shareJoinLink(ev: EventRecord): Promise<void> {
    this.sharingEventId.set(ev.id);
    try {
      const res = await this.eventsApi.generateJoinLink(ev.id);
      const url = `http://localhost:4200${res.joinPath}`;
      await this.copyText(url);
      this.copiedLinkEventId.set(ev.id);
      await this.showToast('Join link copied to clipboard.');
      setTimeout(() => {
        if (this.copiedLinkEventId() === ev.id) this.copiedLinkEventId.set(null);
      }, 1800);
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not create join link.'));
    } finally {
      this.sharingEventId.set(null);
    }
  }

  protected async openPayments(eventId: string): Promise<void> {
    await this.router.navigate(['/payments'], { queryParams: { eventId } });
  }

  protected async openGallery(ev: EventRecord): Promise<void> {
    await this.router.navigate(['/gallery'], {
      queryParams: { eventId: ev.id, clientId: ev.clientId },
    });
  }

  protected async openComingSoon(label: string): Promise<void> {
    await this.showToast(`${label} screen is not added yet.`);
  }

  protected openCreateDrawer(): void {
    this.editingEventId.set(null);
    this.drawerError.set('');
    this.showQuickClient.set(false);
    this.quickClientError.set('');
    const firstClient = this.clients()[0];
    this.eventModel.set({
      clientId: firstClient?.id ?? '',
      eventName: '',
      eventDate: todayIso(),
      eventContact: firstClient?.phoneNumber ?? '',
      alternatePhone: '',
      feeAmount: 0,
      eventLocation: '',
      notes: '',
    });
    this.selectedServices.set(['Camera', 'Candid']);
    this.isDrawerOpen.set(true);
  }

  protected openEditDrawer(ev: EventRecord): void {
    this.editingEventId.set(ev.id);
    this.drawerError.set('');
    this.showQuickClient.set(false);
    this.quickClientError.set('');
    this.eventModel.set({
      clientId: ev.clientId,
      eventName: ev.eventName ?? '',
      eventDate: ev.eventDate ? ev.eventDate.slice(0, 10) : todayIso(),
      eventContact: ev.eventContact,
      alternatePhone: ev.alternatePhone ?? '',
      feeAmount: ev.feeAmount ?? 0,
      eventLocation: ev.eventLocation,
      notes: ev.notes ?? '',
    });
    this.selectedServices.set([...(ev.services ?? [])]);
    this.isDrawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.isDrawerOpen.set(false);
    this.showQuickClient.set(false);
  }

  protected onClientChange(event: Event): void {
    const clientId = (event.target as HTMLSelectElement).value;
    const match = this.clients().find((c) => c.id === clientId);
    this.eventModel.update((prev) => ({
      ...prev,
      clientId,
      eventContact: match?.phoneNumber || prev.eventContact,
    }));
  }

  protected isServiceChecked(service: EventService): boolean {
    return this.selectedServices().includes(service);
  }

  protected toggleService(service: EventService): void {
    this.selectedServices.update((prev) =>
      prev.includes(service) ? prev.filter((s) => s !== service) : [...prev, service],
    );
  }

  protected async saveQuickClient(): Promise<void> {
    this.quickClientError.set('');
    const { name, phoneNumber, email, address } = this.quickClientModel();
    if (!name.trim()) {
      this.quickClientError.set('Client name is required.');
      return;
    }

    this.isCreatingClient.set(true);
    try {
      const created = await this.clientsApi.create({
        name: name.trim(),
        phoneNumber: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      });
      this.clients.update((list) => [created, ...list]);
      this.eventModel.update((prev) => ({
        ...prev,
        clientId: created.id,
        eventContact: created.phoneNumber || prev.eventContact,
      }));
      this.quickClientModel.set({ name: '', phoneNumber: '', email: '', address: '' });
      this.showQuickClient.set(false);
      await this.showToast(`Client "${created.name}" added.`);
    } catch (err) {
      this.quickClientError.set(this.extractError(err, 'Could not create client.'));
    } finally {
      this.isCreatingClient.set(false);
    }
  }

  protected async saveEvent(event: Event): Promise<void> {
    event.preventDefault();
    this.drawerError.set('');
    const model = this.eventModel();

    if (!model.clientId) {
      this.drawerError.set('Please select or add a client.');
      return;
    }
    if (!model.eventDate) {
      this.drawerError.set('Event date is required.');
      return;
    }
    if (!model.eventContact.trim()) {
      this.drawerError.set('Primary phone number is required.');
      return;
    }
    if (!model.eventLocation.trim()) {
      this.drawerError.set('Event location is required.');
      return;
    }

    const payload = {
      clientId: model.clientId,
      eventName: model.eventName.trim() || undefined,
      eventDate: model.eventDate,
      eventContact: model.eventContact.trim(),
      alternatePhone: model.alternatePhone.trim() || undefined,
      feeAmount: Number(model.feeAmount) || 0,
      eventLocation: model.eventLocation.trim(),
      services: this.selectedServices(),
      notes: model.notes.trim() || undefined,
    };

    this.isSaving.set(true);
    try {
      const editId = this.editingEventId();
      if (editId) {
        const updated = await this.eventsApi.update(editId, payload);
        this.events.update((list) => list.map((item) => (item.id === editId ? updated : item)));
        await this.showToast('Event updated.');
      } else {
        const created = await this.eventsApi.create(payload);
        this.events.update((list) => [created, ...list]);
        await this.showToast('Event created.');
      }
      this.closeDrawer();
      void this.notifications.refresh();
    } catch (err) {
      this.drawerError.set(this.extractError(err, 'Could not save event.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async confirmDelete(ev: EventRecord): Promise<void> {
    const label = ev.eventName || ev.client?.name || 'this event';
    const alert = await this.alertCtrl.create({
      header: 'Delete Event',
      message: `Are you sure you want to delete "${label}"?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deleteEvent(ev.id);
          },
        },
      ],
    });
    await alert.present();
  }

  private async deleteEvent(eventId: string): Promise<void> {
    try {
      await this.eventsApi.remove(eventId);
      this.events.update((list) => list.filter((ev) => ev.id !== eventId));
      await this.showToast('Event deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete event.'));
    }
  }

  private async copyText(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2000,
      position: 'bottom',
    });
    await toast.present();
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string; message?: string } | null;
      if (body?.error) return body.error;
      if (body?.message) return body.message;
    }
    return fallback;
  }
}
