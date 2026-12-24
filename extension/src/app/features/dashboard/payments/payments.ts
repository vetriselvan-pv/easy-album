import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import {
  CASH_MODE_OPTIONS,
  PaymentCashMode,
  PaymentEventInfo,
  PaymentRecord,
  PaymentService,
  PaymentSummary,
} from '../../../core/services/payment.service';

@Component({
  selector: 'app-payments',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  templateUrl: './payments.html',
  styleUrl: './payments.scss',
})
export class Payments implements OnInit {
  private paymentService = inject(PaymentService);
  private eventService = inject(EventService);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly cashModeOptions = CASH_MODE_OPTIONS;
  readonly todayDate = new Date().toISOString().slice(0, 10);

  events = signal<PhotoEvent[]>([]);
  searchEventId = signal('');
  selectedEvent = signal<PaymentEventInfo | null>(null);
  summary = signal<PaymentSummary | null>(null);
  payments = signal<PaymentRecord[]>([]);

  isLoadingEvents = signal(false);
  isLoadingPayments = signal(false);
  isSaving = signal(false);
  deletingPaymentId = signal<string | null>(null);
  error = signal('');
  successMessage = signal('');

  paymentForm = this.fb.group({
    amount: [null as number | null, [Validators.required, Validators.min(0.01)]],
    cashMode: ['CASH' as PaymentCashMode, Validators.required],
    paymentDate: [this.todayDate, Validators.required],
    notes: ['', [Validators.maxLength(500)]],
  });

  readonly enteredAmount = signal<number>(0);

  readonly projectedBalance = computed(() => {
    const current = this.summary();
    if (!current) return null;
    const entered = Number(this.enteredAmount() || 0);
    if (!Number.isFinite(entered) || entered <= 0) return current.pendingAmount;
    return Math.max(0, Math.round((current.pendingAmount - entered + Number.EPSILON) * 100) / 100);
  });

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }

    this.paymentForm.controls.amount.valueChanges.subscribe((val) => {
      this.enteredAmount.set(Number(val ?? 0) || 0);
    });

    this.loadEventsList();

    const queryEventId = (this.route.snapshot.queryParamMap.get('eventId') ?? '').trim();
    if (queryEventId) {
      this.searchEventId.set(queryEventId);
      this.loadEventPayments(queryEventId);
    }
  }

  private loadEventsList() {
    this.isLoadingEvents.set(true);
    this.eventService.getEvents().subscribe({
      next: (list) => {
        this.events.set(list);
        this.isLoadingEvents.set(false);
      },
      error: (err) => {
        this.isLoadingEvents.set(false);
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
      },
    });
  }

  findByEventId() {
    const id = this.searchEventId().trim();
    if (!id) {
      this.error.set('Please enter an Event ID to load payment details.');
      return;
    }
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { eventId: id },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.loadEventPayments(id);
  }

  onEventDropdownChange(event: Event) {
    const id = (event.target as HTMLSelectElement).value.trim();
    if (!id) return;
    this.searchEventId.set(id);
    this.findByEventId();
  }

  loadEventPayments(eventId: string) {
    this.isLoadingPayments.set(true);
    this.error.set('');
    this.successMessage.set('');

    this.paymentService.getEventPayments(eventId).subscribe({
      next: (res) => {
        this.selectedEvent.set(res.event);
        this.summary.set(res.summary);
        this.payments.set(res.payments);
        this.isLoadingPayments.set(false);
      },
      error: (err) => {
        this.selectedEvent.set(null);
        this.summary.set(null);
        this.payments.set([]);
        this.isLoadingPayments.set(false);
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'No event found for that Event ID.'));
      },
    });
  }

  submitPayment() {
    this.paymentForm.markAllAsTouched();
    const activeEvent = this.selectedEvent();
    if (!activeEvent || this.paymentForm.invalid || this.isSaving()) return;

    const amount = Number(this.paymentForm.value.amount);
    const cashMode = (this.paymentForm.value.cashMode ?? 'CASH') as PaymentCashMode;
    const paymentDateRaw = this.paymentForm.value.paymentDate ?? this.todayDate;
    const paymentDate = new Date(`${paymentDateRaw}T00:00:00.000Z`).toISOString();
    const notes = (this.paymentForm.value.notes ?? '').trim() || undefined;

    this.isSaving.set(true);
    this.error.set('');
    this.successMessage.set('');

    this.paymentService
      .recordPayment({
        eventId: activeEvent.id,
        amount,
        cashMode,
        paymentDate,
        notes,
      })
      .subscribe({
        next: (res) => {
          this.payments.update((list) => [res.payment, ...list]);
          this.summary.set(res.summary);
          this.paymentForm.reset({
            amount: null,
            cashMode: 'CASH',
            paymentDate: this.todayDate,
            notes: '',
          });
          this.enteredAmount.set(0);
          this.isSaving.set(false);
          this.successMessage.set(
            res.summary.pendingAmount === 0 && res.summary.feeAmount > 0
              ? 'Payment recorded. Event fee is now fully paid!'
              : `Payment recorded. Pending balance: ₹${res.summary.pendingAmount.toFixed(2)}.`,
          );
        },
        error: (err) => {
          this.isSaving.set(false);
          if (err.status === 401) {
            this.authService.logout();
            this.router.navigate(['/login']);
            return;
          }
          this.error.set(this.extractError(err, 'Failed to record payment.'));
        },
      });
  }

  deletePayment(payment: PaymentRecord) {
    if (this.deletingPaymentId()) return;
    this.deletingPaymentId.set(payment.id);
    this.error.set('');
    this.successMessage.set('');

    this.paymentService.deletePayment(payment.id).subscribe({
      next: (res) => {
        this.payments.update((list) => list.filter((item) => item.id !== payment.id));
        this.summary.set(res.summary);
        this.deletingPaymentId.set(null);
        this.successMessage.set('Payment entry deleted and balance updated.');
      },
      error: (err) => {
        this.deletingPaymentId.set(null);
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to delete payment record.'));
      },
    });
  }

  cashModeLabel(mode: PaymentCashMode): string {
    return this.cashModeOptions.find((opt) => opt.value === mode)?.label ?? mode;
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { error?: string; details?: { message?: string }[] } };
    return httpErr?.error?.details?.[0]?.message || httpErr?.error?.error || fallback;
  }
}
