import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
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
  cameraOutline,
  closeOutline,
  eyeOffOutline,
  eyeOutline,
  menuOutline,
  notificationsOutline,
  personAddOutline,
} from 'ionicons/icons';
import type {
  AdminOverview,
  PhotographerDetailGallery,
  PhotographerDetailsResponse,
  PhotographerFormModel,
  PhotographerSummary,
} from '../../core/model/admin.model';
import { SHOOT_STATUS_LABELS, type ShootStatus } from '../../core/model/gallery.model';
import { AdminService } from '../../core/services/admin.service';
import { GalleriesService } from '../../core/services/galleries.service';
import { NotificationsService } from '../../core/services/notifications.service';

@Component({
  selector: 'app-photographers',
  templateUrl: 'photographers.page.html',
  styleUrls: ['photographers.page.scss'],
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
export class PhotographersPage implements OnInit {
  private readonly adminApi = inject(AdminService);
  private readonly galleriesApi = inject(GalleriesService);
  protected readonly notifications = inject(NotificationsService);
  private readonly menuCtrl = inject(MenuController);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly statusLabels = SHOOT_STATUS_LABELS;

  protected readonly overview = signal<AdminOverview>({
    photographers: 0,
    customers: 0,
    clients: 0,
    events: 0,
    shoots: 0,
    photos: 0,
  });
  protected readonly photographers = signal<PhotographerSummary[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');

  protected readonly totalBadge = computed(() => `${this.photographers().length} total`);

  // Notifications modal
  protected readonly isNotifOpen = signal(false);

  // Add Photographer modal
  protected readonly isAddOpen = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly formError = signal('');

  protected readonly photographerModel = signal<PhotographerFormModel>({
    fullName: '',
    studioName: '',
    phoneNumber: '',
    email: '',
    password: '',
  });

  protected readonly photographerForm = form(this.photographerModel, (p) => {
    required(p.fullName);
    maxLength(p.fullName, 120);
    maxLength(p.studioName, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.email, 254);
    required(p.password);
    minLength(p.password, 10);
    maxLength(p.password, 128);
  });

  // Photographer Details modal (Events / Clients / Galleries tabs)
  protected readonly isDetailsOpen = signal(false);
  protected readonly isLoadingDetails = signal(false);
  protected readonly details = signal<PhotographerDetailsResponse | null>(null);
  protected readonly detailsTab = signal<'events' | 'clients' | 'galleries'>('events');

  constructor() {
    addIcons({
      cameraOutline,
      closeOutline,
      eyeOffOutline,
      eyeOutline,
      menuOutline,
      notificationsOutline,
      personAddOutline,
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

  protected openAddDrawer(): void {
    this.formError.set('');
    this.showPassword.set(false);
    this.photographerModel.set({
      fullName: '',
      studioName: '',
      phoneNumber: '',
      email: '',
      password: '',
    });
    this.isAddOpen.set(true);
  }

  protected closeAddDrawer(): void {
    this.isAddOpen.set(false);
  }

  protected async createPhotographer(event: Event): Promise<void> {
    event.preventDefault();
    this.formError.set('');
    const { fullName, studioName, phoneNumber, email, password } = this.photographerModel();

    if (!fullName.trim()) {
      this.formError.set('Full name is required.');
      return;
    }
    if (!phoneNumber.trim() && !email.trim()) {
      this.formError.set('Enter either a mobile number or an email address.');
      return;
    }
    if (password.length < 10) {
      this.formError.set('Password must be at least 10 characters.');
      return;
    }

    this.isSaving.set(true);
    try {
      const created = await this.adminApi.createPhotographer({
        fullName: fullName.trim(),
        studioName: studioName.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
        password,
      });
      this.photographers.update((list) => [created, ...list]);
      this.overview.update((o) => ({ ...o, photographers: o.photographers + 1 }));
      this.closeAddDrawer();
      await this.showToast(`Photographer "${created.studioName || created.fullName}" added.`);
    } catch (err) {
      this.formError.set(this.extractError(err, 'Could not create photographer.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async openDetails(pg: PhotographerSummary): Promise<void> {
    this.isDetailsOpen.set(true);
    this.isLoadingDetails.set(true);
    this.detailsTab.set('events');
    this.details.set(null);
    try {
      const res = await this.adminApi.getPhotographerDetails(pg.id);
      this.details.set(res);
    } catch (err) {
      this.isDetailsOpen.set(false);
      await this.showToast(this.extractError(err, 'Could not load photographer details.'));
    } finally {
      this.isLoadingDetails.set(false);
    }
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

  protected async confirmDeleteGallery(gal: PhotographerDetailGallery): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Gallery',
      message: `Delete "${gal.title}" and all its uploaded photos?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deleteGallery(gal);
          },
        },
      ],
    });
    await alert.present();
  }

  private async deleteGallery(gal: PhotographerDetailGallery): Promise<void> {
    try {
      await this.galleriesApi.remove(gal.id);
      const pgId = this.details()?.photographer.id;
      this.details.update((prev) =>
        prev
          ? {
              ...prev,
              photographer: {
                ...prev.photographer,
                shootCount: Math.max(0, prev.photographer.shootCount - 1),
                photoCount: Math.max(0, (prev.photographer.photoCount ?? 0) - gal.photoCount),
              },
              galleries: prev.galleries.filter((g) => g.id !== gal.id),
            }
          : prev,
      );
      if (pgId) {
        this.photographers.update((list) =>
          list.map((p) =>
            p.id === pgId ? { ...p, shootCount: Math.max(0, p.shootCount - 1) } : p,
          ),
        );
      }
      this.overview.update((o) => ({
        ...o,
        shoots: Math.max(0, o.shoots - 1),
        photos: Math.max(0, o.photos - gal.photoCount),
      }));
      await this.showToast('Gallery deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete gallery.'));
    }
  }

  protected async confirmDelete(pg: PhotographerSummary, event: Event): Promise<void> {
    event.stopPropagation();
    const label = pg.studioName || pg.fullName || 'this photographer';
    const alert = await this.alertCtrl.create({
      header: 'Delete Photographer',
      message: `Are you sure you want to delete "${label}"?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deletePhotographer(pg.id);
          },
        },
      ],
    });
    await alert.present();
  }

  private async deletePhotographer(userId: string): Promise<void> {
    try {
      await this.adminApi.deletePhotographer(userId);
      this.photographers.update((list) => list.filter((p) => p.id !== userId));
      this.overview.update((o) => ({
        ...o,
        photographers: Math.max(0, o.photographers - 1),
      }));
      await this.showToast('Photographer deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete photographer.'));
    }
  }

  private async loadData(showLoader = true): Promise<void> {
    if (showLoader) this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const [overview, photographers] = await Promise.all([
        this.adminApi.getOverview(),
        this.adminApi.getPhotographers(),
      ]);
      this.overview.set(overview);
      this.photographers.set(photographers);
      void this.notifications.refresh();
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load admin overview.'));
    } finally {
      this.isLoading.set(false);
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
    return fallback;
  }
}
