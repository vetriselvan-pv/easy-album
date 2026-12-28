export const EVENT_SERVICES = ['Camera', 'Candid', 'Drone', 'Video'] as const;
export type EventService = (typeof EVENT_SERVICES)[number];

export interface EventClientSummary {
  id: string;
  name: string;
  address?: string;
  phoneNumber?: string;
}

export interface EventRecord {
  id: string;
  clientId: string;
  client?: EventClientSummary;
  eventName?: string;
  eventDate: string;
  eventContact: string;
  alternatePhone?: string;
  feeAmount: number;
  eventLocation: string;
  services: EventService[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateEventPayload {
  clientId: string;
  eventName?: string;
  eventDate: string;
  eventContact: string;
  alternatePhone?: string;
  feeAmount: number;
  eventLocation: string;
  services: EventService[];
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

export interface EventFormModel {
  clientId: string;
  eventName: string;
  eventDate: string;
  eventContact: string;
  alternatePhone: string;
  feeAmount: number;
  eventLocation: string;
  notes: string;
}
