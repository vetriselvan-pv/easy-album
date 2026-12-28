import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  CreateEventPayload,
  EventJoinLinkResponse,
  EventRecord,
} from '../model/event.model';

@Injectable({ providedIn: 'root' })
export class EventsService {
  private readonly http = inject(HttpClient);

  list(): Promise<EventRecord[]> {
    return firstValueFrom(this.http.get<EventRecord[]>(`${getApiBaseUrl()}/events`));
  }

  create(payload: CreateEventPayload): Promise<EventRecord> {
    return firstValueFrom(this.http.post<EventRecord>(`${getApiBaseUrl()}/events`, payload));
  }

  update(eventId: string, payload: Partial<CreateEventPayload>): Promise<EventRecord> {
    return firstValueFrom(
      this.http.patch<EventRecord>(`${getApiBaseUrl()}/events/${eventId}`, payload),
    );
  }

  remove(eventId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${getApiBaseUrl()}/events/${eventId}`));
  }

  generateJoinLink(eventId: string): Promise<EventJoinLinkResponse> {
    return firstValueFrom(
      this.http.post<EventJoinLinkResponse>(`${getApiBaseUrl()}/events/${eventId}/join-link`, {}),
    );
  }
}
