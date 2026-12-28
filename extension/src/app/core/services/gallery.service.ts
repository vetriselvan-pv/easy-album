import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpEvent, HttpEventType, HttpHeaders } from '@angular/common/http';
import { Observable, filter, map } from 'rxjs';
import { ApiService } from './api.service';

export type ShootStatus =
  | 'DRAFT'
  | 'SELECTION_OPEN'
  | 'SELECTION_SUBMITTED'
  | 'ALBUM_PROOF_READY'
  | 'ALBUM_HARDCOPY_READY'
  | 'HANDOVER_TO_CLIENT'
  | 'APPROVED'
  | 'PAID';

export const SHOOT_STATUS_LABELS: Record<ShootStatus, string> = {
  DRAFT: 'Draft',
  SELECTION_OPEN: 'Open for Selection',
  SELECTION_SUBMITTED: 'Selection Submitted',
  ALBUM_PROOF_READY: 'Album Proof Ready',
  ALBUM_HARDCOPY_READY: 'Album Hardcopy Ready',
  HANDOVER_TO_CLIENT: 'Handover to Client',
  APPROVED: 'Approved',
  PAID: 'Payment Done',
};

export const POST_SELECTION_STATUS_OPTIONS: ReadonlyArray<{ value: ShootStatus; label: string }> = [
  { value: 'SELECTION_SUBMITTED', label: 'Selection Submitted' },
  { value: 'ALBUM_PROOF_READY', label: 'Album Proof Ready' },
  { value: 'ALBUM_HARDCOPY_READY', label: 'Album Hardcopy Ready' },
  { value: 'HANDOVER_TO_CLIENT', label: 'Handover to Client' },
  { value: 'PAID', label: 'Payment Done' },
];

export function getShootStatusLabel(status: ShootStatus): string {
  return SHOOT_STATUS_LABELS[status] ?? status.replaceAll('_', ' ');
}

export function isSelectionCompletedStatus(status: ShootStatus): boolean {
  return (
    status === 'SELECTION_SUBMITTED' ||
    status === 'ALBUM_PROOF_READY' ||
    status === 'ALBUM_HARDCOPY_READY' ||
    status === 'HANDOVER_TO_CLIENT' ||
    status === 'APPROVED' ||
    status === 'PAID'
  );
}

export interface ShootSelectionExportResponse {
  shootId: string;
  photoIds: string[];
  filenames: string[];
  csv: string;
}

export function getNextShootAction(
  status: ShootStatus,
): { status: ShootStatus; label: string } | null {
  switch (status) {
    case 'DRAFT':
      return { status: 'SELECTION_OPEN', label: 'Publish' };
    case 'SELECTION_SUBMITTED':
      return { status: 'ALBUM_PROOF_READY', label: 'Mark as Album Proof Ready' };
    case 'ALBUM_PROOF_READY':
      return { status: 'ALBUM_HARDCOPY_READY', label: 'Mark as Album Hardcopy Ready' };
    case 'ALBUM_HARDCOPY_READY':
      return { status: 'HANDOVER_TO_CLIENT', label: 'Mark as Handover to Client' };
    case 'HANDOVER_TO_CLIENT':
    case 'APPROVED':
      return { status: 'PAID', label: 'Payment Done' };
    default:
      return null;
  }
}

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

export interface UpdateShootRequest {
  clientName?: string;
  title?: string;
  pin?: string;
  selectionLimit?: number;
  expiresAt?: string;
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

  updateShoot(shootId: string, data: UpdateShootRequest): Observable<Shoot> {
    return this.api.patch<Shoot>(`/shoots/${shootId}`, data).pipe(
      map((shoot) => ({
        ...shoot,
        id: shoot.id ?? shoot._id ?? shootId,
      })),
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

  getShootSelections(shootId: string): Observable<ShootSelectionExportResponse> {
    return this.api.get<ShootSelectionExportResponse>(
      `/selections/shoots/${encodeURIComponent(shootId)}`,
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

  // Super Admin only: delete a gallery (shoot), its uploaded photos in R2, and selections.
  deleteShoot(shootId: string): Observable<void> {
    return this.api.delete<void>(`/shoots/${shootId}`);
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
