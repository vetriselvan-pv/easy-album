import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  CustomerEventPhotosResponse,
  CustomerEventSummary,
  CustomerSelectionSaveResponse,
  CustomerSelectionSubmitResponse,
  SelectedPhotoRef,
} from '../model/customer.model';

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private readonly http = inject(HttpClient);

  getEvents(): Promise<CustomerEventSummary[]> {
    return firstValueFrom(
      this.http.get<CustomerEventSummary[]>(`${getApiBaseUrl()}/customer/events`),
    );
  }

  getEventPhotos(
    eventId: string,
    page = 1,
    limit = 12,
  ): Promise<CustomerEventPhotosResponse> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return firstValueFrom(
      this.http.get<CustomerEventPhotosResponse>(
        `${getApiBaseUrl()}/customer/events/${eventId}/photos`,
        { params },
      ),
    );
  }

  saveSelections(
    eventId: string,
    selections: SelectedPhotoRef[],
  ): Promise<CustomerSelectionSaveResponse> {
    return firstValueFrom(
      this.http.put<CustomerSelectionSaveResponse>(
        `${getApiBaseUrl()}/customer/events/${eventId}/selections`,
        { selections },
      ),
    );
  }

  submitSelections(
    eventId: string,
    selections: SelectedPhotoRef[],
  ): Promise<CustomerSelectionSubmitResponse> {
    return firstValueFrom(
      this.http.post<CustomerSelectionSubmitResponse>(
        `${getApiBaseUrl()}/customer/events/${eventId}/submit`,
        { selections },
      ),
    );
  }
}
