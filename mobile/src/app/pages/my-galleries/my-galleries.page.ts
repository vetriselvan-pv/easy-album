import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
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
  chevronForwardOutline,
  closeOutline,
  imagesOutline,
  menuOutline,
  notificationsOutline,
} from 'ionicons/icons';
import {
  CUSTOMER_STATUS_LABELS,
  type CustomerEventStatus,
  type CustomerEventSummary,
} from '../../core/model/customer.model';
import { CustomerService } from '../../core/services/customer.service';
import { NotificationsService } from '../../core/services/notifications.service';

@Component({
  selector: 'app-my-galleries',
  templateUrl: 'my-galleries.page.html',
  styleUrls: ['my-galleries.page.scss'],
  imports: [
    DatePipe,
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
export class MyGalleriesPage implements OnInit {
  private readonly router = inject(Router);
  private readonly customerApi = inject(CustomerService);
  protected readonly notifications = inject(NotificationsService);
  private readonly menuCtrl = inject(MenuController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly statusLabels = CUSTOMER_STATUS_LABELS;
  protected readonly events = signal<CustomerEventSummary[]>([]);
  protected readonly isLoading = signal(true);
  protected readonly errorMessage = signal('');
  protected readonly isNotifOpen = signal(false);

  constructor() {
    addIcons({
      chevronForwardOutline,
      closeOutline,
      imagesOutline,
      menuOutline,
      notificationsOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadEvents();
  }

  ionViewWillEnter(): void {
    // Refresh counts/status when returning from the photo selection screen.
    if (!this.isLoading()) {
      void this.loadEvents(false);
    }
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
      const toast = await this.toastCtrl.create({
        message: 'Could not update notifications.',
        duration: 2000,
        position: 'bottom',
      });
      await toast.present();
    }
  }

  protected async handleRefresh(event: RefresherCustomEvent): Promise<void> {
    await this.loadEvents(false);
    await event.target.complete();
  }

  protected async openGallery(ev: CustomerEventSummary): Promise<void> {
    await this.router.navigate(['/my-galleries', ev.id]);
  }

  protected statusBadgeClass(status: CustomerEventStatus): string {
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

  protected progressPercent(selected: number, limit: number): number {
    if (!limit || limit <= 0) return 0;
    return Math.min(100, Math.round((selected / limit) * 100));
  }

  private async loadEvents(showLoader = true): Promise<void> {
    if (showLoader) this.isLoading.set(true);
    this.errorMessage.set('');
    try {
      const list = await this.customerApi.getEvents();
      this.events.set(list);
      void this.notifications.refresh();
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load your galleries.'));
    } finally {
      this.isLoading.set(false);
    }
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
