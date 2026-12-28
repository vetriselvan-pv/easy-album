import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  CreatePaymentPayload,
  CreatePaymentResponse,
  DeletePaymentResponse,
  EventPaymentsResponse,
} from '../model/payment.model';

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  private readonly http = inject(HttpClient);

  getEventPayments(eventId: string): Promise<EventPaymentsResponse> {
    return firstValueFrom(
      this.http.get<EventPaymentsResponse>(`${getApiBaseUrl()}/payments/events/${eventId}`),
    );
  }

  create(payload: CreatePaymentPayload): Promise<CreatePaymentResponse> {
    return firstValueFrom(
      this.http.post<CreatePaymentResponse>(`${getApiBaseUrl()}/payments`, payload),
    );
  }

  remove(paymentId: string): Promise<DeletePaymentResponse> {
    return firstValueFrom(
      this.http.delete<DeletePaymentResponse>(`${getApiBaseUrl()}/payments/${paymentId}`),
    );
  }
}
