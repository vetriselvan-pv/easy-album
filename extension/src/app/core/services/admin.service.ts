import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';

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
  createdAt?: string;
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

  createPhotographer(payload: CreatePhotographerRequest): Observable<PhotographerSummary> {
    return this.api.post<PhotographerSummary>('/admin/photographers', payload);
  }

  deletePhotographer(userId: string): Observable<void> {
    return this.api.delete<void>(`/admin/photographers/${userId}`);
  }
}
