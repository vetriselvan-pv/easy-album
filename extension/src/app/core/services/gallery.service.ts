import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpEventType, HttpHeaders } from '@angular/common/http';
import { Observable, filter, map } from 'rxjs';
import { ApiService } from './api.service';

export type ShootStatus =
  | 'DRAFT'
  | 'SELECTION_OPEN'
  | 'SELECTION_SUBMITTED'
  | 'APPROVED'
  | 'PAID';

export interface Shoot {
  id: string;
  _id?: string;
  clientId?: string;
  eventId?: string;
  clientName: string;
  title: string;
  selectionLimit: number;
  expiresAt: string;
  status: ShootStatus;
  shareToken?: string;
  createdAt: string;
}

export interface CreateShootRequest {
  clientId?: string;
  eventId?: string;
  clientName?: string;
  title?: string;
  pin: string;
  selectionLimit: number;
  expiresAt: string;
}

export interface PresignFileInput {
  fileName: string;
  contentType: string;
  size: number;
}

export interface PresignedUpload {
  photoId: string;
  fileName: string;
  method: 'PUT';
  url: string;
  headers: { 'Content-Type': string };
  size: number;
  expiresIn: number;
}

export interface PresignResponse {
  uploads: PresignedUpload[];
}

export interface ConfirmUploadResponse {
  photoId: string;
  status: 'UPLOADED';
}

export interface ClientAccessResponse {
  shootId: string;
  sessionToken: string;
  expiresIn: number;
}

export interface ClientShootInfo {
  id: string;
  clientName: string;
  title: string;
  selectionLimit: number;
  expiresAt: string;
  status: ShootStatus;
}

export interface ClientPhoto {
  id: string;
  thumbnailUrl: string;
  previewUrl: string;
  selected: boolean;
}

export interface ClientGalleryResponse {
  shoot: ClientShootInfo;
  photos: ClientPhoto[];
}

export interface ToggleSelectionResponse {
  photoIds: string[];
  count: number;
  limit: number;
}

export interface SubmitSelectionResponse {
  status: ShootStatus;
  selectedCount: number;
}

export interface DownloadItem {
  fileName: string;
  url: string;
  expiresIn: number;
}

export interface ClientDownloadsResponse {
  downloads: DownloadItem[];
}

export interface EventPhotoSummary {
  id: string;
  eventName?: string;
  eventDate: string;
  clientName?: string;
}

export interface EventPhotoItem {
  id: string;
  shootId: string;
  shootTitle?: string;
  fileName: string;
  contentType: string;
  size: number;
  url: string;
  expiresIn: number;
  createdAt?: string;
}

export interface EventPhotosResponse {
  event: EventPhotoSummary;
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  photos: EventPhotoItem[];
}

export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/tiff',
]);

export const MAX_UPLOAD_FILE_SIZE = 50 * 1024 * 1024;
export const MAX_PRESIGN_BATCH_SIZE = 25;

@Injectable({
  providedIn: 'root',
})
export class GalleryService {
  private api = inject(ApiService);
  private http = inject(HttpClient);

  private clientHeaders(sessionToken: string): HttpHeaders {
    return new HttpHeaders({ Authorization: `Bearer ${sessionToken}` });
  }

  // Photographer shoot endpoints
  createShoot(data: CreateShootRequest): Observable<Shoot> {
    return this.api.post<Shoot>('/shoots', data);
  }

  getShoots(): Observable<Shoot[]> {
    return this.api.get<Shoot[]>('/shoots').pipe(
      map((shoots) =>
        shoots.map((shoot) => ({
          ...shoot,
          id: shoot.id ?? shoot._id ?? '',
        })),
      ),
    );
  }

  updateShootStatus(shootId: string, status: ShootStatus): Observable<Shoot> {
    return this.api.patch<Shoot>(`/shoots/${shootId}/status`, { status });
  }

  getEventPhotos(eventId: string, page = 1, limit = 12): Observable<EventPhotosResponse> {
    return this.api.get<EventPhotosResponse>(
      `/photos/events/${eventId}?page=${page}&limit=${limit}`,
    );
  }

  // Step 1: Request presigned Cloudflare R2 PUT URLs from the API before contacting R2.
  requestUploadAccess(shootId: string, files: PresignFileInput[]): Observable<PresignResponse> {
    return this.api.post<PresignResponse>(`/photos/shoots/${shootId}/presign`, { files });
  }

  // Step 2: Upload the raw file directly to Cloudflare R2 using the signed URL (no app JWT header).
  uploadToPresignedUrl(
    upload: PresignedUpload,
    file: File,
    onProgress?: (percent: number) => void,
  ): Observable<void> {
    const headers = new HttpHeaders({
      'Content-Type': upload.headers['Content-Type'],
    });

    return this.http
      .put(upload.url, file, {
        headers,
        observe: 'events',
        reportProgress: true,
        responseType: 'text',
      })
      .pipe(
        map((event: HttpEvent<string>) => {
          if (event.type === HttpEventType.UploadProgress && event.total && onProgress) {
            const percent = Math.round((event.loaded / event.total) * 100);
            onProgress(percent);
          }
          return event;
        }),
        filter((event) => event.type === HttpEventType.Response),
        map(() => undefined),
      );
  }

  // Step 3: Notify the API so it verifies R2 object metadata and marks the photo UPLOADED.
  confirmUpload(shootId: string, photoId: string): Observable<ConfirmUploadResponse> {
    return this.api.post<ConfirmUploadResponse>(`/photos/shoots/${shootId}/${photoId}/confirm`, {});
  }

  // Client portal endpoints
  requestClientAccess(shareToken: string, pin: string): Observable<ClientAccessResponse> {
    return this.api.post<ClientAccessResponse>(
      `/shoots/share/${encodeURIComponent(shareToken)}/access`,
      { pin },
      new HttpHeaders(),
    );
  }

  getClientShoot(shootId: string, sessionToken: string): Observable<ClientGalleryResponse> {
    return this.api.get<ClientGalleryResponse>(
      `/shoots/client/${shootId}`,
      this.clientHeaders(sessionToken),
    );
  }

  toggleClientSelection(
    shootId: string,
    photoId: string,
    selected: boolean,
    sessionToken: string,
  ): Observable<ToggleSelectionResponse> {
    return this.api.put<ToggleSelectionResponse>(
      `/selections/client/${shootId}/${photoId}`,
      { selected },
      this.clientHeaders(sessionToken),
    );
  }

  submitClientSelection(
    shootId: string,
    sessionToken: string,
  ): Observable<SubmitSelectionResponse> {
    return this.api.post<SubmitSelectionResponse>(
      `/selections/client/${shootId}/submit`,
      {},
      this.clientHeaders(sessionToken),
    );
  }

  getClientDownloads(
    shootId: string,
    sessionToken: string,
  ): Observable<ClientDownloadsResponse> {
    return this.api.get<ClientDownloadsResponse>(
      `/photos/client/${shootId}/downloads`,
      this.clientHeaders(sessionToken),
    );
  }
}
