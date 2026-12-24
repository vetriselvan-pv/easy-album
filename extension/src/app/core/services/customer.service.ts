import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { EventServiceType } from './event.service';
import { EventPhotoItem, EventPhotoSummary } from './gallery.service';

export type CustomerEventStatus =
  | 'UPCOMING'
  | 'DRAFT'
  | 'SELECTION_OPEN'
  | 'SELECTION_SUBMITTED'
  | 'APPROVED'
  | 'PAID';

export interface CustomerEventSummary {
  id: string;
  eventName?: string;
  eventDate: string;
  eventLocation: string;
  services: EventServiceType[];
  clientName?: string;
  studioName?: string;
  photoCount: number;
  selectionLimit: number;
  selectedCount: number;
  selectionOpen?: boolean;
  status: CustomerEventStatus;
}

export interface CustomerEventDetail extends EventPhotoSummary {
  status: string;
  selectionLimit: number;
  studioName?: string;
}

export interface LinkInviteResponse {
  linked: boolean;
  clientId: string;
  clientName: string;
  studioName: string;
  eventId?: string;
  selectionOpen?: boolean;
}

export interface JoinEventResponse {
  joined: boolean;
  eventId: string;
  eventName: string;
  studioName: string;
  selectionOpen: boolean;
}

export interface CustomerPhotoItem extends EventPhotoItem {
  selected?: boolean;
}

export interface CustomerEventPhotosResponse {
  event: CustomerEventDetail;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  selectedPhotoIds: string[];
  photos: CustomerPhotoItem[];
}

export interface CustomerSelectionItem {
  photoId: string;
  fileName: string;
}

export interface CustomerSubmitResponse {
  eventId: string;
  status: string;
  selectedCount: number;
  fileNames: string[];
  submittedAt: string;
}

@Injectable({
  providedIn: 'root',
})
export class CustomerService {
  private api = inject(ApiService);

  getMyEvents(): Observable<CustomerEventSummary[]> {
    return this.api.get<CustomerEventSummary[]>('/customer/events');
  }

  getEventPhotos(
    eventId: string,
    page = 1,
    limit = 12,
  ): Observable<CustomerEventPhotosResponse> {
    return this.api.get<CustomerEventPhotosResponse>(
      `/customer/events/${eventId}/photos?page=${page}&limit=${limit}`,
    );
  }

  submitSelections(
    eventId: string,
    selections: CustomerSelectionItem[],
  ): Observable<CustomerSubmitResponse> {
    return this.api.post<CustomerSubmitResponse>(`/customer/events/${eventId}/submit`, {
      selections,
    });
  }

  linkInvite(inviteToken: string): Observable<LinkInviteResponse> {
    return this.api.post<LinkInviteResponse>('/customer/link-invite', { inviteToken });
  }

  joinEvent(joinToken: string): Observable<JoinEventResponse> {
    return this.api.post<JoinEventResponse>('/customer/join-event', { joinToken });
  }
}
