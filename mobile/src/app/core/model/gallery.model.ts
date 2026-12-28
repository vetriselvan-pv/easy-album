export const SHOOT_STATUSES = [
  'DRAFT',
  'SELECTION_OPEN',
  'SELECTION_SUBMITTED',
  'ALBUM_PROOF_READY',
  'ALBUM_HARDCOPY_READY',
  'HANDOVER_TO_CLIENT',
  'APPROVED',
  'PAID',
] as const;

export type ShootStatus = (typeof SHOOT_STATUSES)[number];

export const SHOOT_STATUS_LABELS: Record<ShootStatus, string> = {
  DRAFT: 'Draft',
  SELECTION_OPEN: 'Open',
  SELECTION_SUBMITTED: 'Submitted',
  ALBUM_PROOF_READY: 'Proof Ready',
  ALBUM_HARDCOPY_READY: 'Hardcopy Ready',
  HANDOVER_TO_CLIENT: 'Handover',
  APPROVED: 'Approved',
  PAID: 'Paid',
};

export interface ShootRecord {
  _id?: string;
  id?: string;
  clientId?: string;
  eventId?: string;
  clientName: string;
  title: string;
  selectionLimit: number;
  expiresAt: string;
  status: ShootStatus;
  shareToken?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function getShootId(shoot: ShootRecord): string {
  return shoot.id || shoot._id || '';
}

export interface CreateShootPayload {
  clientId: string;
  eventId: string;
  pin: string;
  selectionLimit: number;
  expiresAt: string;
}

export interface UpdateShootPayload {
  pin?: string;
  selectionLimit?: number;
  expiresAt?: string;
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
  event: {
    id: string;
    eventName?: string;
    eventDate?: string;
    clientName?: string;
  };
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  photos: EventPhotoItem[];
}

export interface PresignUploadEntry {
  photoId: string;
  fileName: string;
  method: 'PUT';
  url: string;
  headers: Record<string, string>;
  size: number;
  expiresIn: number;
}

export interface PresignBatchResponse {
  uploads: PresignUploadEntry[];
}

export interface ShootSelectionExportResponse {
  shootId: string;
  photoIds: string[];
  filenames: string[];
  csv: string;
}

export interface GalleryFormModel {
  clientId: string;
  eventId: string;
  selectionLimit: number;
  pin: string;
  expiresAt: string;
}
