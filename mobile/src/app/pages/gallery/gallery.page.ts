import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormField, form, max, maxLength, min, required } from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';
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
  closeOutline,
  cloudUploadOutline,
  copyOutline,
  createOutline,
  downloadOutline,
  imagesOutline,
  menuOutline,
  trashOutline,
} from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import type { ClientRecord } from '../../core/model/client.model';
import type { EventRecord } from '../../core/model/event.model';
import {
  SHOOT_STATUSES,
  SHOOT_STATUS_LABELS,
  getShootId,
  type GalleryFormModel,
  type ShootRecord,
  type ShootSelectionExportResponse,
  type ShootStatus,
} from '../../core/model/gallery.model';
import { ClientsService } from '../../core/services/clients.service';
import { EventsService } from '../../core/services/events.service';
import { GalleriesService } from '../../core/services/galleries.service';

function futureIsoDate(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

@Component({
  selector: 'app-gallery',
  templateUrl: 'gallery.page.html',
  styleUrls: ['gallery.page.scss'],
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
export class GalleryPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly clientsApi = inject(ClientsService);
  private readonly eventsApi = inject(EventsService);
  private readonly galleriesApi = inject(GalleriesService);
  private readonly menuCtrl = inject(MenuController);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  @ViewChild('fileInput') private fileInput?: ElementRef<HTMLInputElement>;

  protected readonly statuses = SHOOT_STATUSES;
  protected readonly statusLabels = SHOOT_STATUS_LABELS;
  protected readonly shootIdOf = getShootId;

  protected readonly clients = signal<ClientRecord[]>([]);
  protected readonly isSuperAdmin = computed(() => this.auth.user()?.role === 'super_admin');
  protected readonly events = signal<EventRecord[]>([]);
  protected readonly shoots = signal<ShootRecord[]>([]);

  protected readonly filterClientId = signal('');
  protected readonly filterEventId = signal('');
  protected readonly selectedShootId = signal('');

  protected readonly filteredEvents = computed(() => {
    const cid = this.filterClientId();
    if (!cid) return this.events();
    return this.events().filter((e) => e.clientId === cid);
  });

  protected readonly filteredShoots = computed(() => {
    const cid = this.filterClientId();
    const eid = this.filterEventId();
    return this.shoots().filter((s) => {
      if (cid && s.clientId && s.clientId !== cid) return false;
      if (eid && s.eventId !== eid) return false;
      return true;
    });
  });

  protected readonly selectedShoot = computed(() => {
    const sid = this.selectedShootId();
    return this.filteredShoots().find((s) => getShootId(s) === sid) ?? null;
  });

  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  // Upload progress state
  protected readonly isUploading = signal(false);
  protected readonly uploadDone = signal(0);
  protected readonly uploadTotal = signal(0);
  protected readonly uploadPercent = computed(() => {
    const total = this.uploadTotal();
    if (total <= 0) return 0;
    return Math.round((this.uploadDone() / total) * 100);
  });

  // Selected filenames export modal state
  protected readonly isExportOpen = signal(false);
  protected readonly isLoadingExport = signal(false);
  protected readonly exportData = signal<ShootSelectionExportResponse | null>(null);

  // Create / Edit Gallery drawer state
  protected readonly isDrawerOpen = signal(false);
  protected readonly editingShootId = signal<string | null>(null);
  protected readonly isSaving = signal(false);
  protected readonly drawerError = signal('');

  protected readonly galleryModel = signal<GalleryFormModel>({
    clientId: '',
    eventId: '',
    selectionLimit: 50,
    pin: '',
    expiresAt: futureIsoDate(30),
  });

  protected readonly galleryForm = form(this.galleryModel, (p) => {
    maxLength(p.pin, 12);
    required(p.selectionLimit);
    min(p.selectionLimit, 1);
    max(p.selectionLimit, 1000);
    required(p.expiresAt);
  });

  protected readonly drawerEvents = computed(() => {
    const cid = this.galleryModel().clientId;
    if (!cid) return this.events();
    return this.events().filter((e) => e.clientId === cid);
  });

  constructor() {
    addIcons({
      closeOutline,
      cloudUploadOutline,
      copyOutline,
      createOutline,
      downloadOutline,
      imagesOutline,
      menuOutline,
      trashOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const qClient = this.route.snapshot.queryParamMap.get('clientId')?.trim() ?? '';
    const qEvent = this.route.snapshot.queryParamMap.get('eventId')?.trim() ?? '';
    if (qClient) this.filterClientId.set(qClient);
    if (qEvent) this.filterEventId.set(qEvent);
    await this.loadAll();
  }

  protected async openMenu(): Promise<void> {
    await this.menuCtrl.open('studio-menu');
  }

  protected async handleRefresh(event: RefresherCustomEvent): Promise<void> {
    await this.loadAll(false);
    await event.target.complete();
  }

  protected statusBadgeClass(status: ShootStatus): string {
    switch (status) {
      case 'SELECTION_OPEN':
        return 'ea-badge--primary';
      case 'SELECTION_SUBMITTED':
        return 'ea-badge--warning';
      case 'ALBUM_PROOF_READY':
      case 'ALBUM_HARDCOPY_READY':
      case 'HANDOVER_TO_CLIENT':
        return 'ea-badge--info';
      case 'APPROVED':
      case 'PAID':
        return 'ea-badge--success';
      default:
        return 'ea-badge--neutral';
    }
  }

  protected onFilterClientChange(event: Event): void {
    const cid = (event.target as HTMLSelectElement).value;
    this.filterClientId.set(cid);
    this.filterEventId.set('');
    this.syncSelectedShoot();
  }

  protected onFilterEventChange(event: Event): void {
    const eid = (event.target as HTMLSelectElement).value;
    this.filterEventId.set(eid);
    this.syncSelectedShoot();
  }

  protected selectShoot(shoot: ShootRecord): void {
    const sid = getShootId(shoot);
    if (this.selectedShootId() === sid) {
      this.selectedShootId.set('');
      return;
    }
    this.selectedShootId.set(sid);
  }

  protected triggerFilePicker(): void {
    const shoot = this.selectedShoot();
    if (!shoot) {
      void this.showToast('Select or create a gallery first.');
      return;
    }
    if (shoot.status !== 'DRAFT') {
      void this.showToast('Uploads are only allowed while status is Draft.');
      return;
    }
    this.fileInput?.nativeElement.click();
  }

  protected async onFilesSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;

    const shoot = this.selectedShoot();
    if (!shoot) return;

    this.isUploading.set(true);
    this.uploadDone.set(0);
    this.uploadTotal.set(files.length);
    try {
      const res = await this.galleriesApi.uploadFiles(
        getShootId(shoot),
        files,
        (done, total) => {
          this.uploadDone.set(done);
          this.uploadTotal.set(total);
        },
      );
      await this.showToast(
        res.failed > 0
          ? `Uploaded ${res.uploaded}, failed ${res.failed}.`
          : `Uploaded ${res.uploaded} photo(s). Tap View & Select Photos to preview.`,
      );
    } catch (err) {
      await this.showToast(this.extractError(err, 'Photo upload failed.'));
    } finally {
      this.isUploading.set(false);
    }
  }

  protected async onStatusChange(shoot: ShootRecord, event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const nextStatus = select.value as ShootStatus;
    const sid = getShootId(shoot);
    if (!nextStatus || nextStatus === shoot.status) return;

    try {
      const updated = await this.galleriesApi.updateStatus(sid, nextStatus);
      this.shoots.update((list) =>
        list.map((s) => (getShootId(s) === sid ? { ...s, status: updated.status } : s)),
      );
      await this.showToast(`Status updated to ${this.statusLabels[updated.status]}.`);
    } catch (err) {
      // Snap back dropdown on rejection (e.g., 409 unpaid balance guard).
      select.value = shoot.status;
      const msg = this.extractError(err, 'Could not update status.');
      const alert = await this.alertCtrl.create({
        header: 'Status Update Blocked',
        message: msg,
        buttons: ['OK'],
      });
      await alert.present();
    }
  }

  protected async openSelectionScreen(shoot: ShootRecord): Promise<void> {
    if (!shoot.eventId) {
      await this.showToast('This gallery is not linked to an event yet.');
      return;
    }
    await this.router.navigate(['/my-galleries', shoot.eventId], {
      queryParams: { from: 'gallery' },
    });
  }

  protected async openSelectedFiles(shoot: ShootRecord): Promise<void> {
    this.isExportOpen.set(true);
    this.isLoadingExport.set(true);
    this.exportData.set(null);
    try {
      const data = await this.galleriesApi.getSelections(getShootId(shoot));
      this.exportData.set(data);
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not load selected files.'));
      this.isExportOpen.set(false);
    } finally {
      this.isLoadingExport.set(false);
    }
  }

  protected async copyFilenames(): Promise<void> {
    const list = this.exportData()?.filenames ?? [];
    if (!list.length) return;
    await this.copyText(list.join('\n'));
    await this.showToast('Selected filenames copied.');
  }

  protected downloadFile(format: 'txt' | 'csv'): void {
    const data = this.exportData();
    if (!data || !data.filenames.length) return;
    const content = format === 'csv' ? data.csv : data.filenames.join('\n');
    const mime = format === 'csv' ? 'text/csv' : 'text/plain';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `selected-photos-${data.shootId.slice(-6)}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected openCreateDrawer(): void {
    this.editingShootId.set(null);
    this.drawerError.set('');
    const preClient = this.filterClientId() || this.clients()[0]?.id || '';
    const matchingEvent =
      this.filterEventId() ||
      this.events().find((e) => !preClient || e.clientId === preClient)?.id ||
      '';
    this.galleryModel.set({
      clientId: preClient,
      eventId: matchingEvent,
      selectionLimit: 50,
      pin: '',
      expiresAt: futureIsoDate(30),
    });
    this.isDrawerOpen.set(true);
  }

  protected openEditDrawer(shoot: ShootRecord): void {
    this.editingShootId.set(getShootId(shoot));
    this.drawerError.set('');
    this.galleryModel.set({
      clientId: shoot.clientId ?? '',
      eventId: shoot.eventId ?? '',
      selectionLimit: shoot.selectionLimit,
      pin: '',
      expiresAt: shoot.expiresAt ? shoot.expiresAt.slice(0, 10) : futureIsoDate(30),
    });
    this.isDrawerOpen.set(true);
  }

  protected closeDrawer(): void {
    this.isDrawerOpen.set(false);
  }

  protected onDrawerClientChange(event: Event): void {
    const clientId = (event.target as HTMLSelectElement).value;
    const firstEvent = this.events().find((e) => !clientId || e.clientId === clientId);
    this.galleryModel.update((prev) => ({
      ...prev,
      clientId,
      eventId: firstEvent?.id ?? '',
    }));
  }

  protected onDrawerEventChange(event: Event): void {
    const eventId = (event.target as HTMLSelectElement).value;
    this.galleryModel.update((prev) => ({ ...prev, eventId }));
  }

  protected async saveGallery(event: Event): Promise<void> {
    event.preventDefault();
    this.drawerError.set('');
    const model = this.galleryModel();
    const editId = this.editingShootId();

    if (!editId && (!model.clientId || !model.eventId)) {
      this.drawerError.set('Please select a client and event.');
      return;
    }
    if (!editId && !/^\d{4,12}$/.test(model.pin.trim())) {
      this.drawerError.set('PIN must be 4 to 12 digits.');
      return;
    }
    if (editId && model.pin.trim() && !/^\d{4,12}$/.test(model.pin.trim())) {
      this.drawerError.set('PIN must be 4 to 12 digits.');
      return;
    }
    if (!model.expiresAt) {
      this.drawerError.set('Please select an expiry date.');
      return;
    }

    this.isSaving.set(true);
    try {
      const expiresIso = new Date(`${model.expiresAt}T23:59:59.000Z`).toISOString();
      if (editId) {
        const updated = await this.galleriesApi.update(editId, {
          selectionLimit: Number(model.selectionLimit) || 50,
          expiresAt: expiresIso,
          ...(model.pin.trim() ? { pin: model.pin.trim() } : {}),
        });
        this.shoots.update((list) =>
          list.map((s) => (getShootId(s) === editId ? { ...s, ...updated } : s)),
        );
        await this.showToast('Gallery updated.');
      } else {
        const created = await this.galleriesApi.create({
          clientId: model.clientId,
          eventId: model.eventId,
          pin: model.pin.trim(),
          selectionLimit: Number(model.selectionLimit) || 50,
          expiresAt: expiresIso,
        });
        this.shoots.update((list) => [created, ...list]);
        this.selectedShootId.set(getShootId(created));
        await this.showToast('Gallery created.');
      }
      this.closeDrawer();
    } catch (err) {
      this.drawerError.set(this.extractError(err, 'Could not save gallery.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async confirmDelete(shoot: ShootRecord): Promise<void> {
    if (!this.isSuperAdmin()) {
      await this.showToast('Only super admin can delete galleries.');
      return;
    }
    const alert = await this.alertCtrl.create({
      header: 'Delete Gallery',
      message: `Delete "${shoot.title}" and all its uploaded photos?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deleteShoot(getShootId(shoot));
          },
        },
      ],
    });
    await alert.present();
  }

  private async deleteShoot(shootId: string): Promise<void> {
    try {
      await this.galleriesApi.remove(shootId);
      this.shoots.update((list) => list.filter((s) => getShootId(s) !== shootId));
      this.syncSelectedShoot();
      await this.showToast('Gallery deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete gallery.'));
    }
  }

  private async loadAll(showLoader = true): Promise<void> {
    if (showLoader) this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const [clients, events, shoots] = await Promise.all([
        this.clientsApi.list(),
        this.eventsApi.list(),
        this.galleriesApi.list(),
      ]);
      this.clients.set(clients);
      this.events.set(events);
      this.shoots.set(shoots);
      this.syncSelectedShoot();
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load galleries.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  private syncSelectedShoot(): void {
    const visible = this.filteredShoots();
    const current = this.selectedShootId();
    if (current && visible.some((s) => getShootId(s) === current)) return;
    // Only auto-select when filtered to a specific event (e.g., from Events -> View Photos).
    if (this.filterEventId() && visible.length > 0) {
      this.selectedShootId.set(getShootId(visible[0]));
      return;
    }
    this.selectedShootId.set('');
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
      duration: 2200,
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
    if (err instanceof Error) return err.message;
    return fallback;
  }
}
