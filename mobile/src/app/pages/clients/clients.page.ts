import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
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
  chatbubbleOutline,
  checkmarkOutline,
  closeOutline,
  copyOutline,
  keyOutline,
  locationOutline,
  mailOutline,
  menuOutline,
  notificationsOutline,
  peopleOutline,
  personAddOutline,
  phonePortraitOutline,
  searchOutline,
  shareSocialOutline,
} from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import type {
  ClientFormModel,
  ClientRecord,
  ShareAccessBundle,
} from '../../core/model/client.model';
import type { EventRecord } from '../../core/model/event.model';
import { ClientsService } from '../../core/services/clients.service';
import { EventsService } from '../../core/services/events.service';
import { NotificationsService } from '../../core/services/notifications.service';

@Component({
  selector: 'app-clients',
  templateUrl: 'clients.page.html',
  styleUrls: ['clients.page.scss'],
  imports: [
    DatePipe,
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
export class ClientsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly clientsApi = inject(ClientsService);
  private readonly eventsApi = inject(EventsService);
  protected readonly notifications = inject(NotificationsService);
  private readonly menuCtrl = inject(MenuController);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly clients = signal<ClientRecord[]>([]);
  protected readonly events = signal<EventRecord[]>([]);
  protected readonly searchQuery = signal('');
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  protected readonly filteredClients = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.clients();
    return this.clients().filter((c) => {
      const hay = [c.name, c.phoneNumber ?? '', c.email ?? '', c.address ?? '']
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  });

  protected readonly countLabel = computed(() => {
    const n = this.filteredClients().length;
    return `Showing ${n} ${n === 1 ? 'client' : 'clients'}`;
  });

  // One-Time Share Access Card state
  protected readonly shareBundle = signal<ShareAccessBundle | null>(null);
  protected readonly shareMode = signal<'new' | 'existing'>('new');
  protected readonly copiedKey = signal<'link' | 'password' | 'whatsapp' | null>(null);
  protected readonly invitingClientId = signal<string | null>(null);

  // Notification modal state
  protected readonly isNotifOpen = signal(false);

  // Add / Edit Client drawer state
  protected readonly isDrawerOpen = signal(false);
  protected readonly editingClientId = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly drawerError = signal('');

  protected readonly clientModel = signal<ClientFormModel>({
    name: '',
    phoneNumber: '',
    email: '',
    address: '',
    eventId: '',
  });

  protected readonly clientForm = form(this.clientModel, (p) => {
    required(p.name);
    maxLength(p.name, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.email, 254);
    maxLength(p.address, 300);
  });

  constructor() {
    addIcons({
      chatbubbleOutline,
      checkmarkOutline,
      closeOutline,
      copyOutline,
      keyOutline,
      locationOutline,
      mailOutline,
      menuOutline,
      notificationsOutline,
      peopleOutline,
      personAddOutline,
      phonePortraitOutline,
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
      const [clients, events] = await Promise.all([
        this.clientsApi.list(),
        this.eventsApi.list().catch(() => [] as EventRecord[]),
      ]);
      this.clients.set(clients);
      this.events.set(events);
      void this.notifications.refresh();
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load clients.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  protected statusLabel(client: ClientRecord): string {
    if (client.isLinked) return 'Linked';
    if (client.loginEnabled) return 'Invite Ready';
    return 'No Login';
  }

  protected statusBadgeClass(client: ClientRecord): string {
    if (client.isLinked) return 'ea-badge--success';
    if (client.loginEnabled) return 'ea-badge--primary';
    return 'ea-badge--neutral';
  }

  protected openCreateDrawer(): void {
    this.editingClientId.set(null);
    this.drawerError.set('');
    this.clientModel.set({
      name: '',
      phoneNumber: '',
      email: '',
      address: '',
      eventId: '',
    });
    this.isDrawerOpen.set(true);
  }

  protected openEditDrawer(client: ClientRecord): void {
    this.editingClientId.set(client.id);
    this.drawerError.set('');
    this.clientModel.set({
      name: client.name,
      phoneNumber: client.phoneNumber ?? '',
      email: client.email ?? '',
      address: client.address ?? '',
      eventId: '',
    });
    this.isDrawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.isDrawerOpen.set(false);
  }

  protected async saveClient(event: Event): Promise<void> {
    event.preventDefault();
    this.drawerError.set('');
    const { name, phoneNumber, email, address, eventId } = this.clientModel();

    if (!name.trim()) {
      this.drawerError.set('Client name is required.');
      return;
    }

    this.isSaving.set(true);
    try {
      const editId = this.editingClientId();
      if (editId) {
        const updated = await this.clientsApi.update(editId, {
          name: name.trim(),
          phoneNumber: phoneNumber.trim(),
          email: email.trim(),
          address: address.trim(),
        });
        this.clients.update((list) => list.map((c) => (c.id === editId ? updated : c)));
        this.closeDrawer();
        await this.showToast('Client updated.');
      } else {
        const created = await this.clientsApi.create({
          name: name.trim(),
          phoneNumber: phoneNumber.trim() || undefined,
          email: email.trim() || undefined,
          address: address.trim() || undefined,
          eventId: eventId || undefined,
        });
        this.clients.update((list) => [created, ...list]);
        this.closeDrawer();

        if (created.joinUrl && created.invitePath) {
          this.shareBundle.set({
            clientName: created.name,
            phoneNumber: created.phoneNumber,
            email: created.email,
            joinUrl: created.joinUrl,
            invitePath: created.invitePath,
            defaultPassword: created.defaultPassword,
            existingUser: Boolean(created.existingUser),
          });
          this.shareMode.set(created.existingUser ? 'existing' : 'new');
          await this.showToast('Client added. Share access card is ready.');
        } else {
          await this.showToast('Client added to Client Master.');
        }
        void this.notifications.refresh();
      }
    } catch (err) {
      this.drawerError.set(this.extractError(err, 'Could not save client.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async generateInvite(client: ClientRecord): Promise<void> {
    this.invitingClientId.set(client.id);
    try {
      const res = await this.clientsApi.generateInvite(client.id);
      this.shareBundle.set({
        clientName: client.name,
        phoneNumber: res.phoneNumber || client.phoneNumber,
        email: client.email,
        joinUrl: res.joinUrl,
        invitePath: res.invitePath,
        defaultPassword: res.defaultPassword,
        existingUser: res.existingUser,
      });
      this.shareMode.set(res.existingUser ? 'existing' : 'new');
      this.clients.update((list) =>
        list.map((c) => (c.id === client.id ? { ...c, loginEnabled: true } : c)),
      );
      await this.showToast('Join link generated.');
      void this.notifications.refresh();
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not generate join link.'));
    } finally {
      this.invitingClientId.set(null);
    }
  }

  protected async copyField(key: 'link' | 'password', value: string): Promise<void> {
    await this.copyText(value);
    this.copiedKey.set(key);
    await this.showToast(key === 'link' ? 'Join link copied.' : 'Temporary password copied.');
    setTimeout(() => {
      if (this.copiedKey() === key) this.copiedKey.set(null);
    }, 1600);
  }

  protected async copyWhatsappMessage(bundle: ShareAccessBundle): Promise<void> {
    const studio = this.auth.user()?.studioName || this.auth.user()?.fullName || 'Easy Album Studio';
    const isNew = this.shareMode() === 'new' && Boolean(bundle.defaultPassword);
    const lines = [
      `Hello ${bundle.clientName},`,
      `${studio} has invited you to view and select photos on Easy Album.`,
      `Join link: ${bundle.joinUrl}`,
    ];
    if (bundle.phoneNumber) {
      lines.push(`Login mobile: ${bundle.phoneNumber}`);
    }
    if (isNew && bundle.defaultPassword) {
      lines.push(`Temporary password: ${bundle.defaultPassword}`);
      lines.push('You will be asked to set a new password when you sign in.');
    }
    await this.copyText(lines.join('\n'));
    this.copiedKey.set('whatsapp');
    await this.showToast('WhatsApp share message copied.');
    setTimeout(() => {
      if (this.copiedKey() === 'whatsapp') this.copiedKey.set(null);
    }, 1600);
  }

  protected dismissShareCard(): void {
    this.shareBundle.set(null);
  }

  protected async confirmDelete(client: ClientRecord): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Client',
      message: `Are you sure you want to delete "${client.name}"?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deleteClient(client.id);
          },
        },
      ],
    });
    await alert.present();
  }

  private async deleteClient(clientId: string): Promise<void> {
    try {
      await this.clientsApi.remove(clientId);
      this.clients.update((list) => list.filter((c) => c.id !== clientId));
      await this.showToast('Client deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete client.'));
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
