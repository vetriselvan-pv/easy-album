export type CustomerEventStatus =
  | 'UPCOMING'
  | 'DRAFT'
  | 'SELECTION_OPEN'
  | 'SELECTION_SUBMITTED'
  | 'ALBUM_PROOF_READY'
  | 'ALBUM_HARDCOPY_READY'
  | 'HANDOVER_TO_CLIENT'
  | 'APPROVED'
  | 'PAID';

export const CUSTOMER_STATUS_LABELS: Record<CustomerEventStatus, string> = {
  UPCOMING: 'Upcoming',
  DRAFT: 'Draft',
  SELECTION_OPEN: 'Open',
  SELECTION_SUBMITTED: 'Submitted',
  ALBUM_PROOF_READY: 'Proof Ready',
  ALBUM_HARDCOPY_READY: 'Hardcopy Ready',
  HANDOVER_TO_CLIENT: 'Handover',
  APPROVED: 'Approved',
  PAID: 'Paid',
};

export interface CustomerEventSummary {
  id: string;
  eventName?: string;
  eventDate: string;
  eventLocation?: string;
  services: string[];
  clientName?: string;
  studioName: string;
  photoCount: number;
  selectionLimit: number;
  selectedCount: number;
  selectionOpen: boolean;
  status: CustomerEventStatus;
}

export interface CustomerPhotoItem {
  id: string;
  shootId: string;
  shootTitle?: string;
  fileName: string;
  contentType: string;
  size: number;
  url: string;
  expiresIn: number;
  selected: boolean;
  createdAt?: string;
}

export interface SelectedPhotoRef {
  photoId: string;
  fileName: string;
}

export interface CustomerEventPhotosResponse {
  event: {
    id: string;
    eventName?: string;
    eventDate?: string;
    clientName?: string;
    studioName: string;
    status: CustomerEventStatus;
    canEditSelection: boolean;
    selectionLimit: number;
  };
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  selectedPhotoIds: string[];
  selectedPhotos: SelectedPhotoRef[];
  photos: CustomerPhotoItem[];
}

export interface CustomerSelectionSaveResponse {
  eventId: string;
  status: CustomerEventStatus;
  selectedCount: number;
  fileNames: string[];
  savedAt: string;
}

export interface CustomerSelectionSubmitResponse {
  eventId: string;
  status: CustomerEventStatus;
  updated: boolean;
  selectedCount: number;
  fileNames: string[];
  submittedAt: string;
}
