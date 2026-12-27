import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonInput,
  IonItem,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { DataService, EventItem, EventPaymentsResponse } from '../../core/data.service';

@Component({
  selector: 'app-payments',
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonItem,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonButton,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Payments</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-card>
        <ion-card-content>
          <ion-item lines="full">
            <ion-select
              label="Pick Event"
              labelPlacement="stacked"
              [(ngModel)]="eventId"
              (ionChange)="lookup()"
              placeholder="Choose an event"
            >
              @for (ev of events(); track ev.id) {
                <ion-select-option [value]="ev.id">
                  {{ ev.eventName || ev.client?.name || ev.id }}
                </ion-select-option>
              }
            </ion-select>
          </ion-item>

          <ion-item lines="full">
            <ion-input
              label="Or paste Event ID"
              labelPlacement="stacked"
              [(ngModel)]="eventId"
              placeholder="24-char Event ID"
              class="ea-mono"
            ></ion-input>
          </ion-item>

          <ion-button expand="block" class="ion-margin-top" (click)="lookup()" [disabled]="!eventId.trim()">
            Load Payments
          </ion-button>
        </ion-card-content>
      </ion-card>

      @if (error()) {
        <div class="ea-alert ea-alert--error">{{ error() }}</div>
      }
      @if (notice()) {
        <div class="ea-alert ea-alert--success">{{ notice() }}</div>
      }

      @if (details(); as d) {
        <ion-card>
          <ion-card-header>
            <ion-card-title style="font-size:17px">{{ d.event.eventName }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center">
              <div>
                <div style="font-size:11px;color:#584141">Fee</div>
                <strong class="ea-tabular">₹{{ d.summary.feeAmount | number: '1.0-2' }}</strong>
              </div>
              <div>
                <div style="font-size:11px;color:#584141">Paid</div>
                <strong class="ea-tabular" style="color:#15803d">₹{{ d.summary.totalPaid | number: '1.0-2' }}</strong>
              </div>
              <div>
                <div style="font-size:11px;color:#584141">Pending</div>
                <strong
                  class="ea-tabular"
                  [style.color]="d.summary.pendingAmount > 0 ? '#ba1a1a' : '#15803d'"
                >
                  ₹{{ d.summary.pendingAmount | number: '1.0-2' }}
                </strong>
              </div>
            </div>
          </ion-card-content>
        </ion-card>

        <ion-card>
          <ion-card-header>
            <ion-card-title style="font-size:16px">Record Payment</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            <ion-item lines="full">
              <ion-input
                label="Amount (₹)"
                labelPlacement="stacked"
                type="number"
                [(ngModel)]="amount"
                placeholder="500"
              ></ion-input>
            </ion-item>
            <ion-item lines="full">
              <ion-select label="Cash Mode" labelPlacement="stacked" [(ngModel)]="cashMode">
                <ion-select-option value="CASH">Cash</ion-select-option>
                <ion-select-option value="UPI">UPI</ion-select-option>
                <ion-select-option value="CARD">Card</ion-select-option>
                <ion-select-option value="BANK_TRANSFER">Bank Transfer</ion-select-option>
                <ion-select-option value="CHEQUE">Cheque</ion-select-option>
              </ion-select>
            </ion-item>
            <ion-item lines="full">
              <ion-input label="Date" labelPlacement="stacked" type="date" [(ngModel)]="paymentDate"></ion-input>
            </ion-item>
            <ion-button expand="block" class="ion-margin-top" (click)="save()" [disabled]="saving()">
              {{ saving() ? 'Saving...' : 'Save Payment' }}
            </ion-button>
          </ion-card-content>
        </ion-card>

        <ion-card>
          <ion-card-header>
            <ion-card-title style="font-size:16px">History ({{ d.payments.length }})</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            @if (d.payments.length === 0) {
              <p style="margin:0;color:#584141;font-size:13px">No payments recorded yet.</p>
            } @else {
              @for (p of d.payments; track p.id) {
                <div
                  style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e6dcdd"
                >
                  <div>
                    <div style="font-weight:600" class="ea-tabular">₹{{ p.amount | number: '1.2-2' }}</div>
                    <div style="font-size:12px;color:#584141">{{ p.paymentDate | date: 'mediumDate' : 'UTC' }}</div>
                  </div>
                  <span class="ea-badge ea-badge--neutral">{{ p.cashMode }}</span>
                </div>
              }
            }
          </ion-card-content>
        </ion-card>
      }
    </ion-content>
  `,
})
export class PaymentsPage implements OnInit {
  private data = inject(DataService);
  private route = inject(ActivatedRoute);

  events = signal<EventItem[]>([]);
  details = signal<EventPaymentsResponse | null>(null);
  saving = signal(false);
  error = signal('');
  notice = signal('');

  eventId = '';
  amount = '';
  cashMode = 'UPI';
  paymentDate = new Date().toISOString().slice(0, 10);

  ngOnInit() {
    this.data.getEvents().subscribe({ next: (list) => this.events.set(list) });
    this.route.queryParamMap.subscribe((params) => {
      const id = params.get('eventId');
      if (id) {
        this.eventId = id;
        this.lookup();
      }
    });
  }

  lookup() {
    if (!this.eventId.trim()) return;
    this.error.set('');
    this.notice.set('');
    this.data.getEventPayments(this.eventId.trim()).subscribe({
      next: (res) => this.details.set(res),
      error: (err) => {
        this.details.set(null);
        this.error.set(err.error?.error || 'Event not found.');
      },
    });
  }

  save() {
    const amt = Number(this.amount);
    if (!this.eventId.trim() || !(amt > 0)) {
      this.error.set('Enter a valid payment amount.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.data
      .recordPayment({
        eventId: this.eventId.trim(),
        amount: amt,
        cashMode: this.cashMode,
        paymentDate: this.paymentDate,
      })
      .subscribe({
        next: () => {
          this.amount = '';
          this.saving.set(false);
          this.notice.set('Payment recorded.');
          this.lookup();
        },
        error: (err) => {
          this.saving.set(false);
          this.error.set(err.error?.error || 'Failed to record payment.');
        },
      });
  }
}
