import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, min, required } from '@angular/forms/signals';
import { ActivatedRoute } from '@angular/router';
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
  cardOutline,
  closeOutline,
  menuOutline,
  notificationsOutline,
  qrCodeOutline,
  trashOutline,
} from 'ionicons/icons';
import type { EventRecord } from '../../core/model/event.model';
import {
  CASH_MODE_LABELS,
  PAYMENT_CASH_MODES,
  type EventPaymentsResponse,
  type PaymentCashMode,
  type PaymentFormModel,
  type PaymentRecord,
} from '../../core/model/payment.model';
import { EventsService } from '../../core/services/events.service';
import { NotificationsService } from '../../core/services/notifications.service';
import { PaymentsService } from '../../core/services/payments.service';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

@Component({
  selector: 'app-payments',
  templateUrl: 'payments.page.html',
  styleUrls: ['payments.page.scss'],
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
export class PaymentsPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly eventsApi = inject(EventsService);
  private readonly paymentsApi = inject(PaymentsService);
  protected readonly notifications = inject(NotificationsService);
  private readonly menuCtrl = inject(MenuController);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly cashModes = PAYMENT_CASH_MODES;
  protected readonly modeLabels = CASH_MODE_LABELS;

  protected readonly events = signal<EventRecord[]>([]);
  protected readonly lookupId = signal('');
  protected readonly selectedEventId = signal('');
  protected readonly details = signal<EventPaymentsResponse | null>(null);

  protected readonly isLoadingEvents = signal(true);
  protected readonly isLoadingDetails = signal(false);
  protected readonly isSaving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly formError = signal('');
  protected readonly isNotifOpen = signal(false);

  protected readonly paymentModel = signal<PaymentFormModel>({
    amount: 0,
    cashMode: 'UPI',
    paymentDate: todayIso(),
    notes: '',
  });

  protected readonly paymentForm = form(this.paymentModel, (p) => {
    required(p.amount);
    min(p.amount, 0.01);
    required(p.cashMode);
    required(p.paymentDate);
    maxLength(p.notes, 500);
  });

  protected readonly enteredAmount = computed(() => {
    const val = Number(this.paymentModel().amount);
    return Number.isFinite(val) && val > 0 ? val : 0;
  });

  protected readonly balanceAfterPayment = computed(() => {
    const pending = this.details()?.summary.pendingAmount ?? 0;
    return Math.max(0, Math.round((pending - this.enteredAmount()) * 100) / 100);
  });

  constructor() {
    addIcons({
      cardOutline,
      closeOutline,
      menuOutline,
      notificationsOutline,
      qrCodeOutline,
      trashOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const paramEventId = this.route.snapshot.queryParamMap.get('eventId')?.trim() ?? '';
    await this.loadEvents(paramEventId);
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
    await this.loadEvents(this.selectedEventId());
    await event.target.complete();
  }

  protected shortId(id: string): string {
    return id.length > 8 ? `EVT-${id.slice(-8).toUpperCase()}` : id;
  }

  protected modeBadgeClass(mode: PaymentCashMode): string {
    switch (mode) {
      case 'UPI':
        return 'ea-badge--primary';
      case 'BANK_TRANSFER':
        return 'ea-badge--info';
      case 'CASH':
        return 'ea-badge--success';
      case 'CARD':
        return 'ea-badge--tertiary';
      case 'CHEQUE':
        return 'ea-badge--warning';
      default:
        return 'ea-badge--neutral';
    }
  }

  protected onLookupInput(event: Event): void {
    this.lookupId.set((event.target as HTMLInputElement).value);
  }

  protected async lookupByEventId(): Promise<void> {
    const id = this.lookupId().trim();
    if (!id) {
      this.errorMessage.set('Enter an Event ID to look up payments.');
      return;
    }
    await this.loadEventPayments(id);
  }

  protected async onSelectEvent(event: Event): Promise<void> {
    const id = (event.target as HTMLSelectElement).value;
    if (!id) {
      this.selectedEventId.set('');
      this.lookupId.set('');
      this.details.set(null);
      return;
    }
    await this.loadEventPayments(id);
  }

  protected async recordPayment(event: Event): Promise<void> {
    event.preventDefault();
    this.formError.set('');
    const eventId = this.selectedEventId();
    if (!eventId) {
      this.formError.set('Select an event first.');
      return;
    }

    const { amount, cashMode, paymentDate, notes } = this.paymentModel();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      this.formError.set('Amount must be greater than 0.');
      return;
    }
    if (!paymentDate) {
      this.formError.set('Please choose a payment date.');
      return;
    }

    this.isSaving.set(true);
    try {
      const res = await this.paymentsApi.create({
        eventId,
        amount: numericAmount,
        cashMode,
        paymentDate,
        notes: notes.trim() || undefined,
      });

      this.details.update((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              payments: [res.payment, ...prev.payments],
            }
          : prev,
      );
      this.paymentModel.set({
        amount: 0,
        cashMode,
        paymentDate: todayIso(),
        notes: '',
      });
      await this.showToast(
        res.summary.isFullyPaid ? 'Event is now fully paid!' : 'Payment recorded.',
      );
      void this.notifications.refresh();
    } catch (err) {
      this.formError.set(this.extractError(err, 'Could not record payment.'));
    } finally {
      this.isSaving.set(false);
    }
  }

  protected async confirmDelete(payment: PaymentRecord): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Payment',
      message: `Remove ₹${payment.amount} (${this.modeLabels[payment.cashMode]}) payment record?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            void this.deletePayment(payment.id);
          },
        },
      ],
    });
    await alert.present();
  }

  private async deletePayment(paymentId: string): Promise<void> {
    try {
      const res = await this.paymentsApi.remove(paymentId);
      this.details.update((prev) =>
        prev
          ? {
              ...prev,
              summary: res.summary,
              payments: prev.payments.filter((p) => p.id !== paymentId),
            }
          : prev,
      );
      await this.showToast('Payment record deleted.');
    } catch (err) {
      await this.showToast(this.extractError(err, 'Could not delete payment record.'));
    }
  }

  private async loadEvents(preferredEventId: string): Promise<void> {
    this.isLoadingEvents.set(true);
    this.errorMessage.set('');
    try {
      const list = await this.eventsApi.list();
      this.events.set(list);
      void this.notifications.refresh();

      const targetId =
        preferredEventId || this.selectedEventId() || list[0]?.id || '';
      if (targetId) {
        await this.loadEventPayments(targetId);
      } else {
        this.details.set(null);
      }
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not load events.'));
    } finally {
      this.isLoadingEvents.set(false);
    }
  }

  private async loadEventPayments(eventId: string): Promise<void> {
    this.isLoadingDetails.set(true);
    this.errorMessage.set('');
    this.formError.set('');
    this.selectedEventId.set(eventId);
    this.lookupId.set(eventId);
    try {
      const res = await this.paymentsApi.getEventPayments(eventId);
      this.details.set(res);
    } catch (err) {
      this.details.set(null);
      this.errorMessage.set(this.extractError(err, 'Event not found or could not load payments.'));
    } finally {
      this.isLoadingDetails.set(false);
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
