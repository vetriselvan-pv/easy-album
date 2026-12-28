import type { ShootStatus } from './gallery.model';

export interface AdminOverview {
  photographers: number;
  customers: number;
  clients: number;
  events: number;
  shoots: number;
  photos: number;
}

export interface PhotographerSummary {
  id: string;
  fullName?: string;
  studioName?: string;
  email?: string;
  phoneNumber?: string;
  role: string;
  clientCount: number;
  eventCount: number;
  shootCount: number;
  photoCount?: number;
  createdAt?: string;
}

export interface CreatePhotographerPayload {
  fullName: string;
  studioName?: string;
  phoneNumber?: string;
  email?: string;
  password: string;
}

export interface PhotographerDetailClient {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  loginEnabled: boolean;
  createdAt?: string;
}

export interface PhotographerDetailEvent {
  id: string;
  eventName: string;
  clientName?: string;
  eventDate: string;
  eventLocation: string;
  eventContact: string;
  feeAmount: number;
  services: string[];
}

export interface PhotographerDetailGallery {
  id: string;
  title: string;
  clientName: string;
  eventId?: string;
  status: ShootStatus;
  selectionLimit: number;
  expiresAt: string;
  photoCount: number;
  createdAt?: string;
}

export interface PhotographerDetailsResponse {
  photographer: PhotographerSummary;
  clients: PhotographerDetailClient[];
  events: PhotographerDetailEvent[];
  galleries: PhotographerDetailGallery[];
}

export interface PhotographerFormModel {
  fullName: string;
  studioName: string;
  phoneNumber: string;
  email: string;
  password: string;
}
