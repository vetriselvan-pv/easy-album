import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  AdminOverview,
  CreatePhotographerPayload,
  PhotographerDetailsResponse,
  PhotographerSummary,
} from '../model/admin.model';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  getOverview(): Promise<AdminOverview> {
    return firstValueFrom(this.http.get<AdminOverview>(`${getApiBaseUrl()}/admin/overview`));
  }

  getPhotographers(): Promise<PhotographerSummary[]> {
    return firstValueFrom(
      this.http.get<PhotographerSummary[]>(`${getApiBaseUrl()}/admin/photographers`),
    );
  }

  getPhotographerDetails(userId: string): Promise<PhotographerDetailsResponse> {
    return firstValueFrom(
      this.http.get<PhotographerDetailsResponse>(
        `${getApiBaseUrl()}/admin/photographers/${userId}/details`,
      ),
    );
  }

  createPhotographer(payload: CreatePhotographerPayload): Promise<PhotographerSummary> {
    return firstValueFrom(
      this.http.post<PhotographerSummary>(`${getApiBaseUrl()}/admin/photographers`, payload),
    );
  }

  deletePhotographer(userId: string): Promise<void> {
    return firstValueFrom(
      this.http.delete<void>(`${getApiBaseUrl()}/admin/photographers/${userId}`),
    );
  }
}
