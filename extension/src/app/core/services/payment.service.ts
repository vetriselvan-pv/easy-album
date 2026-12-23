import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';

export type PaymentCashMode =
  | 'CASH'
  | 'UPI'
  | 'CARD'
  | 'BANK_TRANSFER'
  | 'CHEQUE'
  | 'OTHER';

export const CASH_MODE_OPTIONS: ReadonlyArray<{ value: PaymentCashMode; label: string }> = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'OTHER', label: 'Other' },
];

export interface PaymentRecord {
  id: string;
  eventId: string;
  clientId: string;
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes?: string;
  createdAt?: string;
}

export interface PaymentSummary {
  feeAmount: number;
  totalPaid: number;
  pendingAmount: number;
  overpaidAmount: number;
  paymentCount: number;
  isFullyPaid: boolean;
}

export interface PaymentEventInfo {
  id: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  eventContact: string;
  alternatePhone?: string;
  clientId: string;
  clientName?: string;
  clientPhone?: string;
  feeAmount: number;
}

export interface EventPaymentsResponse {
  event: PaymentEventInfo;
  summary: PaymentSummary;
  payments: PaymentRecord[];
}

export interface CreatePaymentRequest {
  eventId: string;
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes?: string;
}

export interface CreatePaymentResponse {
  payment: PaymentRecord;
  summary: PaymentSummary;
}

export interface DeletePaymentResponse {
  deleted: boolean;
  summary: PaymentSummary;
}

@Injectable({
  providedIn: 'root',
})
export class PaymentService {
  private api = inject(ApiService);

  getEventPayments(eventId: string): Observable<EventPaymentsResponse> {
    return this.api.get<EventPaymentsResponse>(`/payments/events/${encodeURIComponent(eventId)}`);
  }

  recordPayment(payload: CreatePaymentRequest): Observable<CreatePaymentResponse> {
    return this.api.post<CreatePaymentResponse>('/payments', payload);
  }

  deletePayment(paymentId: string): Observable<DeletePaymentResponse> {
    return this.api.delete<DeletePaymentResponse>(`/payments/${encodeURIComponent(paymentId)}`);
  }
}
