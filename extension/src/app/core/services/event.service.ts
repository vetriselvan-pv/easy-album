import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { Client } from './client.service';

export type EventServiceType = 'CAMERA' | 'CANDID' | 'DRONE' | 'VIDEO';

export const EVENT_SERVICE_OPTIONS: ReadonlyArray<{ value: EventServiceType; label: string }> = [
  { value: 'CAMERA', label: 'Camera' },
  { value: 'CANDID', label: 'Candid' },
  { value: 'DRONE', label: 'Drone' },
  { value: 'VIDEO', label: 'Video' },
];

export interface PhotoEvent {
  id: string;
  clientId: string;
  client?: Pick<Client, 'id' | 'name' | 'address' | 'phoneNumber'>;
  eventName?: string;
  eventDate: string;
  eventContact: string;
  alternatePhone?: string;
  feeAmount?: number;
  eventLocation: string;
  services: EventServiceType[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateEventRequest {
  clientId: string;
  eventName?: string;
  eventDate: string;
  eventContact: string;
  alternatePhone?: string;
  feeAmount?: number;
  eventLocation: string;
  services: EventServiceType[];
  notes?: string;
}

export interface UpdateEventRequest {
  clientId?: string;
  eventName?: string;
  eventDate?: string;
  eventContact?: string;
  alternatePhone?: string;
  feeAmount?: number;
  eventLocation?: string;
  services?: EventServiceType[];
  notes?: string;
}

export interface EventJoinLinkResponse {
  eventId: string;
  eventName?: string;
  joinToken: string;
  joinPath: string;
  expiresAt: string;
  requiresPhoneMatch: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class EventService {
  private api = inject(ApiService);

  getEvents(): Observable<PhotoEvent[]> {
    return this.api.get<PhotoEvent[]>('/events');
  }

  createEvent(payload: CreateEventRequest): Observable<PhotoEvent> {
    return this.api.post<PhotoEvent>('/events', payload);
  }

  updateEvent(eventId: string, payload: UpdateEventRequest): Observable<PhotoEvent> {
    return this.api.patch<PhotoEvent>(`/events/${eventId}`, payload);
  }

  generateJoinLink(eventId: string): Observable<EventJoinLinkResponse> {
    return this.api.post<EventJoinLinkResponse>(`/events/${eventId}/join-link`, {});
  }

  deleteEvent(eventId: string): Observable<void> {
    return this.api.delete<void>(`/events/${eventId}`);
  }
}
