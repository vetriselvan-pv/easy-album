export interface GalleryFormModel {
  clientId: string;
  eventId: string;
  pin: string;
  selectionLimit: number;
  expiresAt: string;
}

export interface GalleryFormSubmitPayload {
  clientId: string;
  eventId: string;
  clientName: string;
  title: string;
  pin: string;
  selectionLimit: number;
  expiresAt: string;
}

export interface GalleryUpdateSubmitPayload {
  shootId: string;
  title?: string;
  pin?: string;
  selectionLimit: number;
  expiresAt: string;
}

export interface PinFormModel {
  pin: string;
}
