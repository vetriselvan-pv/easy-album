export interface ClientRecord {
  id: string;
  name: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
  normalizedPhone?: string;
  loginEnabled: boolean;
  isLinked: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateClientPayload {
  name: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  eventId?: string;
}

export interface UpdateClientPayload {
  name?: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
}

export interface CreateClientResponse extends ClientRecord {
  existingUser?: boolean;
  loginCreated?: boolean;
  defaultPassword?: string;
  inviteToken?: string;
  invitePath?: string;
  joinUrl?: string;
  expiresAt?: string;
  eventId?: string;
}

export interface ClientInviteResponse {
  clientId: string;
  phoneNumber?: string;
  existingUser: boolean;
  loginCreated: boolean;
  defaultPassword?: string;
  inviteToken: string;
  invitePath: string;
  joinUrl: string;
  expiresAt: string;
  eventId?: string;
}

export interface ShareAccessBundle {
  clientName: string;
  phoneNumber?: string;
  email?: string;
  joinUrl: string;
  invitePath: string;
  defaultPassword?: string;
  existingUser: boolean;
}

export interface QuickClientFormModel {
  name: string;
  phoneNumber: string;
  email: string;
  address: string;
}

export interface ClientFormModel {
  name: string;
  phoneNumber: string;
  email: string;
  address: string;
  eventId: string;
}
