import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { getApiBaseUrl } from './api.config';
import { AuthService } from './auth.service';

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

export function shootStatusLabel(status: string): string {
  return SHOOT_STATUS_LABELS[status as ShootStatus] ?? status.replaceAll('_', ' ');
}

export function isSelectionEditable(status?: string): boolean {
  return status === 'SELECTION_OPEN' || status === 'SELECTION_SUBMITTED';
}

export function isSelectionCompleted(status: string): boolean {
  return (
    status === 'SELECTION_SUBMITTED' ||
    status === 'ALBUM_PROOF_READY' ||
    status === 'ALBUM_HARDCOPY_READY' ||
    status === 'HANDOVER_TO_CLIENT' ||
    status === 'APPROVED' ||
    status === 'PAID'
  );
}

export function nextShootAction(status: ShootStatus): { status: ShootStatus; label: string } | null {
  switch (status) {
    case 'DRAFT':
      return { status: 'SELECTION_OPEN', label: 'Publish' };
    case 'SELECTION_SUBMITTED':
      return { status: 'ALBUM_PROOF_READY', label: 'Mark Proof Ready' };
    case 'ALBUM_PROOF_READY':
      return { status: 'ALBUM_HARDCOPY_READY', label: 'Mark Hardcopy Ready' };
    case 'ALBUM_HARDCOPY_READY':
      return { status: 'HANDOVER_TO_CLIENT', label: 'Mark Handover' };
    case 'HANDOVER_TO_CLIENT':
    case 'APPROVED':
      return { status: 'PAID', label: 'Payment Done' };
    default:
      return null;
  }
}

export interface ClientItem {
  id: string;
  name: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  loginEnabled?: boolean;
}

export interface EventItem {
  id: string;
  clientId: string;
  client?: { id: string; name: string; phoneNumber?: string };
  eventName?: string;
  eventDate: string;
  eventLocation: string;
  eventContact: string;
  alternatePhone?: string;
  feeAmount?: number;
  services: string[];
  notes?: string;
}

export interface ShootItem {
  id: string;
  _id?: string;
  eventId?: string;
  clientId?: string;
  clientName: string;
  title: string;
  selectionLimit: number;
  expiresAt: string;
  status: ShootStatus;
  shareToken?: string;
}

export interface SelectionExport {
  shootId: string;
  photoIds: string[];
  filenames: string[];
  csv: string;
}

export interface PaymentSummary {
  feeAmount: number;
  totalPaid: number;
  pendingAmount: number;
  overpaidAmount: number;
  paymentCount: number;
  isFullyPaid: boolean;
}

export interface PaymentRecord {
  id: string;
  eventId: string;
  amount: number;
  cashMode: string;
  paymentDate: string;
  notes?: string;
}

export interface EventPaymentsResponse {
  event: {
    id: string;
    eventName: string;
    clientName?: string;
    feeAmount: number;
  };
  summary: PaymentSummary;
  payments: PaymentRecord[];
}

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
  clientCount: number;
  eventCount: number;
  shootCount: number;
  photoCount?: number;
}

export interface PhotographerDetailsResponse {
  photographer: PhotographerSummary;
  clients: ClientItem[];
  events: {
    id: string;
    eventName: string;
    clientName?: string;
    eventDate: string;
    eventLocation: string;
    feeAmount: number;
  }[];
  galleries: {
    id: string;
    title: string;
    clientName: string;
    status: ShootStatus;
    photoCount: number;
    selectionLimit: number;
  }[];
}

export interface CustomerEventSummary {
  id: string;
  eventName?: string;
  eventDate: string;
  eventLocation: string;
  studioName?: string;
  photoCount: number;
  selectedCount: number;
  selectionLimit: number;
  status: string;
}

export interface PhotoItem {
  id: string;
  fileName: string;
  url: string;
  selected?: boolean;
}

export interface CustomerEventPhotosResponse {
  event: {
    id: string;
    eventName?: string;
    eventDate: string;
    studioName?: string;
    status: string;
    canEditSelection?: boolean;
    selectionLimit: number;
  };
  page: number;
  total: number;
  hasMore: boolean;
  selectedPhotoIds: string[];
  selectedPhotos?: { photoId: string; fileName: string }[];
  photos: PhotoItem[];
}

@Injectable({ providedIn: 'root' })
export class DataService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  private headers(): HttpHeaders {
    const token = this.auth.getToken();
    return token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : new HttpHeaders();
  }

  private url(path: string): string {
    return `${getApiBaseUrl()}${path}`;
  }

  // Studio endpoints
  getEvents(): Observable<EventItem[]> {
    return this.http.get<EventItem[]>(this.url('/events'), { headers: this.headers() });
  }

  getClients(): Observable<ClientItem[]> {
    return this.http.get<ClientItem[]>(this.url('/clients'), { headers: this.headers() });
  }

  getShoots(): Observable<ShootItem[]> {
    return this.http
      .get<ShootItem[]>(this.url('/shoots'), { headers: this.headers() })
      .pipe(map((items) => items.map((s) => ({ ...s, id: s.id ?? s._id ?? '' }))));
  }

  updateShootStatus(shootId: string, status: ShootStatus): Observable<ShootItem> {
    return this.http.patch<ShootItem>(
      this.url(`/shoots/${encodeURIComponent(shootId)}/status`),
      { status },
      { headers: this.headers() },
    );
  }

  getShootSelections(shootId: string): Observable<SelectionExport> {
    return this.http.get<SelectionExport>(
      this.url(`/selections/shoots/${encodeURIComponent(shootId)}`),
      { headers: this.headers() },
    );
  }

  getEventPayments(eventId: string): Observable<EventPaymentsResponse> {
    return this.http.get<EventPaymentsResponse>(
      this.url(`/payments/events/${encodeURIComponent(eventId)}`),
      { headers: this.headers() },
    );
  }

  recordPayment(payload: {
    eventId: string;
    amount: number;
    cashMode: string;
    paymentDate: string;
    notes?: string;
  }): Observable<{ payment: PaymentRecord; summary: PaymentSummary }> {
    return this.http.post<{ payment: PaymentRecord; summary: PaymentSummary }>(
      this.url('/payments'),
      payload,
      { headers: this.headers() },
    );
  }

  // Super Admin endpoints
  getAdminOverview(): Observable<AdminOverview> {
    return this.http.get<AdminOverview>(this.url('/admin/overview'), { headers: this.headers() });
  }

  getPhotographers(): Observable<PhotographerSummary[]> {
    return this.http.get<PhotographerSummary[]>(this.url('/admin/photographers'), {
      headers: this.headers(),
    });
  }

  getPhotographerDetails(userId: string): Observable<PhotographerDetailsResponse> {
    return this.http.get<PhotographerDetailsResponse>(
      this.url(`/admin/photographers/${encodeURIComponent(userId)}/details`),
      { headers: this.headers() },
    );
  }

  // Customer endpoints
  getCustomerEvents(): Observable<CustomerEventSummary[]> {
    return this.http.get<CustomerEventSummary[]>(this.url('/customer/events'), {
      headers: this.headers(),
    });
  }

  getCustomerEventPhotos(eventId: string, page = 1, limit = 16): Observable<CustomerEventPhotosResponse> {
    return this.http.get<CustomerEventPhotosResponse>(
      this.url(`/customer/events/${encodeURIComponent(eventId)}/photos?page=${page}&limit=${limit}`),
      { headers: this.headers() },
    );
  }

  saveCustomerSelections(
    eventId: string,
    selections: { photoId: string; fileName: string }[],
  ): Observable<{ selectedCount: number; status: string }> {
    return this.http.put<{ selectedCount: number; status: string }>(
      this.url(`/customer/events/${encodeURIComponent(eventId)}/selections`),
      { selections },
      { headers: this.headers() },
    );
  }

  submitCustomerSelections(
    eventId: string,
    selections: { photoId: string; fileName: string }[],
  ): Observable<{ selectedCount: number; status: string; updated?: boolean }> {
    return this.http.post<{ selectedCount: number; status: string; updated?: boolean }>(
      this.url(`/customer/events/${encodeURIComponent(eventId)}/submit`),
      { selections },
      { headers: this.headers() },
    );
  }
}
