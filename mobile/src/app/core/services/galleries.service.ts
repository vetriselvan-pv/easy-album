import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  CreateShootPayload,
  EventPhotosResponse,
  PresignBatchResponse,
  ShootRecord,
  ShootSelectionExportResponse,
  ShootStatus,
  UpdateShootPayload,
} from '../model/gallery.model';

@Injectable({ providedIn: 'root' })
export class GalleriesService {
  private readonly http = inject(HttpClient);

  list(): Promise<ShootRecord[]> {
    return firstValueFrom(this.http.get<ShootRecord[]>(`${getApiBaseUrl()}/shoots`));
  }

  create(payload: CreateShootPayload): Promise<ShootRecord> {
    return firstValueFrom(
      this.http.post<ShootRecord>(`${getApiBaseUrl()}/shoots`, payload),
    );
  }

  update(shootId: string, payload: UpdateShootPayload): Promise<ShootRecord> {
    return firstValueFrom(
      this.http.patch<ShootRecord>(`${getApiBaseUrl()}/shoots/${shootId}`, payload),
    );
  }

  updateStatus(shootId: string, status: ShootStatus): Promise<ShootRecord> {
    return firstValueFrom(
      this.http.patch<ShootRecord>(`${getApiBaseUrl()}/shoots/${shootId}/status`, { status }),
    );
  }

  remove(shootId: string): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${getApiBaseUrl()}/shoots/${shootId}`));
  }

  getEventPhotos(eventId: string, page = 1, limit = 12): Promise<EventPhotosResponse> {
    const params = new HttpParams().set('page', String(page)).set('limit', String(limit));
    return firstValueFrom(
      this.http.get<EventPhotosResponse>(`${getApiBaseUrl()}/photos/events/${eventId}`, {
        params,
      }),
    );
  }

  getSelections(shootId: string): Promise<ShootSelectionExportResponse> {
    return firstValueFrom(
      this.http.get<ShootSelectionExportResponse>(`${getApiBaseUrl()}/selections/shoots/${shootId}`),
    );
  }

  async uploadFiles(
    shootId: string,
    files: File[],
    onProgress: (done: number, total: number) => void,
  ): Promise<{ uploaded: number; failed: number }> {
    const allowed = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/heic',
      'image/heif',
      'image/tiff',
    ]);
    const validFiles = files.filter((f) => allowed.has(f.type));
    if (validFiles.length === 0) {
      throw new Error('Select JPEG, PNG, WebP, HEIC, or TIFF images.');
    }

    const total = validFiles.length;
    let done = 0;
    let uploaded = 0;
    let failed = 0;
    onProgress(0, total);

    // Backend accepts up to 25 files per presign batch.
    for (let i = 0; i < validFiles.length; i += 25) {
      const batch = validFiles.slice(i, i + 25);
      const presign = await firstValueFrom(
        this.http.post<PresignBatchResponse>(`${getApiBaseUrl()}/photos/shoots/${shootId}/presign`, {
          files: batch.map((f) => ({
            fileName: f.name,
            contentType: f.type,
            size: f.size,
          })),
        }),
      );

      for (let j = 0; j < presign.uploads.length; j++) {
        const entry = presign.uploads[j];
        const file = batch[j];
        try {
          const putRes = await fetch(entry.url, {
            method: 'PUT',
            headers: entry.headers,
            body: file,
          });
          if (!putRes.ok) {
            failed++;
          } else {
            await firstValueFrom(
              this.http.post(`${getApiBaseUrl()}/photos/shoots/${shootId}/${entry.photoId}/confirm`, {}),
            );
            uploaded++;
          }
        } catch {
          failed++;
        }
        done++;
        onProgress(done, total);
      }
    }

    return { uploaded, failed };
  }
}
