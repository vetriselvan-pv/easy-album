export interface ClientFormModel {
  name: string;
  email: string;
  phoneNumber: string;
  address: string;
  eventId: string;
}

export interface QuickClientFormModel {
  name: string;
  phoneNumber: string;
  address: string;
}

export interface QuickClientPayload {
  name: string;
  phoneNumber?: string;
  address?: string;
}

export interface ShareInviteBundle {
  clientId: string;
  clientName: string;
  contact: string;
  url: string;
  existingUser: boolean;
  defaultPassword?: string;
}
