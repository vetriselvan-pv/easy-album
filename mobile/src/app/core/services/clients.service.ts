import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  ClientInviteResponse,
  ClientRecord,
  CreateClientPayload,
  CreateClientResponse,
  UpdateClientPayload,
} from '../model/client.model';

@Injectable({ providedIn: 'root' })
export class ClientsService {
  private readonly http = inject(HttpClient);

  list(): Promise<ClientRecord[]> {
    return firstValueFrom(this.http.get<ClientRecord[]>(`${getApiBaseUrl()}/clients`));
  }

  create(payload: CreateClientPayload): Promise<CreateClientResponse> {
    return firstValueFrom(
      this.http.post<CreateClientResponse>(`${getApiBaseUrl()}/clients`, payload),
    );
  }

  update(clientId: string, payload: UpdateClientPayload): Promise<ClientRecord> {
    return firstValueFrom(
      this.http.patch<ClientRecord>(`${getApiBaseUrl()}/clients/${clientId}`, payload),
    );
  }

  remove(clientId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${getApiBaseUrl()}/clients/${clientId}`));
  }

  generateInvite(clientId: string, eventId?: string): Promise<ClientInviteResponse> {
    return firstValueFrom(
      this.http.post<ClientInviteResponse>(
        `${getApiBaseUrl()}/clients/${clientId}/invite`,
        eventId ? { eventId } : {},
      ),
    );
  }
}
