import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { EventServiceType } from './event.service';
import { ShootStatus } from './gallery.service';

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
  role: 'photographer';
  clientCount: number;
  eventCount: number;
  shootCount: number;
  photoCount?: number;
  createdAt?: string;
}

export interface PhotographerClientItem {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  loginEnabled: boolean;
  createdAt?: string;
}

export interface PhotographerEventItem {
  id: string;
  eventName: string;
  clientName?: string;
  eventDate: string;
  eventLocation: string;
  eventContact: string;
  feeAmount: number;
  services: EventServiceType[];
}

export interface PhotographerGalleryItem {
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
  clients: PhotographerClientItem[];
  events: PhotographerEventItem[];
  galleries: PhotographerGalleryItem[];
}

export interface CreatePhotographerRequest {
  fullName: string;
  studioName?: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

@Injectable({
  providedIn: 'root',
})
export class AdminService {
  private api = inject(ApiService);

  getOverview(): Observable<AdminOverview> {
    return this.api.get<AdminOverview>('/admin/overview');
  }

  getPhotographers(): Observable<PhotographerSummary[]> {
    return this.api.get<PhotographerSummary[]>('/admin/photographers');
  }

  getPhotographerDetails(userId: string): Observable<PhotographerDetailsResponse> {
    return this.api.get<PhotographerDetailsResponse>(
      `/admin/photographers/${encodeURIComponent(userId)}/details`,
    );
  }

  createPhotographer(payload: CreatePhotographerRequest): Observable<PhotographerSummary> {
    return this.api.post<PhotographerSummary>('/admin/photographers', payload);
  }

  deletePhotographer(userId: string): Observable<void> {
    return this.api.delete<void>(`/admin/photographers/${userId}`);
  }
}
