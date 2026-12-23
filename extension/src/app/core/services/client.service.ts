import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';

export interface Client {
  id: string;
  name: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
  normalizedPhone?: string;
  loginEnabled?: boolean;
  isLinked?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateClientRequest {
  name: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
  eventId?: string;
}

export interface CreateClientResponse extends Client {
  existingUser?: boolean;
  loginCreated?: boolean;
  defaultPassword?: string;
  inviteToken?: string;
  invitePath?: string;
  joinUrl?: string;
  expiresAt?: string;
  eventId?: string;
}

export interface UpdateClientRequest {
  name?: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
}

export interface ClientInviteResponse {
  clientId: string;
  phoneNumber?: string;
  existingUser?: boolean;
  loginCreated?: boolean;
  defaultPassword?: string;
  inviteToken: string;
  invitePath: string;
  joinUrl?: string;
  expiresAt: string;
  eventId?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ClientService {
  private api = inject(ApiService);

  getClients(): Observable<Client[]> {
    return this.api.get<Client[]>('/clients');
  }

  createClient(payload: CreateClientRequest): Observable<CreateClientResponse> {
    return this.api.post<CreateClientResponse>('/clients', payload);
  }

  updateClient(clientId: string, payload: UpdateClientRequest): Observable<Client> {
    return this.api.patch<Client>(`/clients/${clientId}`, payload);
  }

  generateInvite(clientId: string, eventId?: string): Observable<ClientInviteResponse> {
    return this.api.post<ClientInviteResponse>(
      `/clients/${clientId}/invite`,
      eventId ? { eventId } : {},
    );
  }

  deleteClient(clientId: string): Observable<void> {
    return this.api.delete<void>(`/clients/${clientId}`);
  }
}
