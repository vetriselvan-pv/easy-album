import type { AuthUser } from './auth.model';

export type InviteMode = 'join' | 'invite';
export type JoinViewState = 'new' | 'existing' | 'logged-in';

export interface InvitePreview {
  mode: InviteMode;
  studioName: string;
  eventName?: string;
  eventDate?: string;
  eventLocation?: string;
  clientName?: string;
  phoneDisplay?: string;
  existingAccount: boolean;
  mustChangePassword: boolean;
  hasAccount: boolean;
}

export interface JoinEventPreviewResponse {
  eventId: string;
  eventName?: string;
  eventDate?: string;
  eventLocation?: string;
  studioName: string;
  clientName?: string;
  phoneHint?: string;
  requiresPhoneMatch: boolean;
  existingAccount: boolean;
  mustChangePassword: boolean;
  expiresAt: string;
}

export interface ClientInvitePreviewResponse {
  clientName: string;
  phoneNumber?: string;
  email?: string;
  studioName: string;
  existingAccount: boolean;
  mustChangePassword: boolean;
  hasAccount: boolean;
  event?: {
    id: string;
    eventName?: string;
    eventDate?: string;
    eventLocation?: string;
  };
  expiresAt: string;
}

export interface InviteSetPasswordResponse {
  message: string;
  token: string;
  user: AuthUser;
  eventId?: string;
  eventName?: string;
  studioName?: string;
  selectionOpen?: boolean;
}

export interface JoinLinkActionResponse {
  joined?: boolean;
  eventId?: string;
  eventName?: string;
  studioName?: string;
  selectionOpen?: boolean;
}

export interface SetPasswordFormModel {
  fullName: string;
  defaultPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface ExistingSignInFormModel {
  identifier: string;
  password: string;
}
