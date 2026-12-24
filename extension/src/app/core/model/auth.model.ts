export type UserRole = 'super_admin' | 'photographer' | 'customer';

export interface AuthUser {
  id: string;
  email?: string;
  phoneNumber?: string;
  fullName?: string;
  studioName?: string;
  role?: UserRole;
  mustChangePassword?: boolean;
}

export interface AuthResponse {
  message: string;
  token: string;
  user: AuthUser;
}

export interface LoginRequest {
  identifier?: string;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface RegisterRequest {
  email?: string;
  phoneNumber?: string;
  password: string;
  fullName?: string;
  studioName?: string;
  role?: UserRole;
}

export interface InviteEventSummary {
  id: string;
  eventName: string;
  eventDate?: string;
  eventLocation?: string;
}

export interface InviteInfoResponse {
  clientName: string;
  phoneNumber?: string;
  email?: string;
  studioName: string;
  existingAccount: boolean;
  mustChangePassword?: boolean;
  hasAccount?: boolean;
  event?: InviteEventSummary;
  expiresAt: string;
}

export interface JoinLinkInfoResponse {
  eventId: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  studioName: string;
  clientName?: string;
  phoneHint?: string;
  requiresPhoneMatch: boolean;
  existingAccount: boolean;
  mustChangePassword?: boolean;
  expiresAt: string;
}

export interface SetPasswordJoinResponse extends AuthResponse {
  eventId?: string;
  eventName?: string;
  studioName?: string;
  selectionOpen?: boolean;
}

export interface SendOtpResponse {
  message: string;
  phoneNumber: string;
  expiresIn: number;
  resendIn: number;
  delivered: boolean;
  devOtp?: string;
}

export interface LoginFormModel {
  email: string;
  password: string;
  fullName: string;
  studioName: string;
  role: UserRole;
}

export interface OtpFormModel {
  phoneNumber: string;
  otp: string;
}

export interface SetPasswordFormModel {
  fullName: string;
  defaultPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export interface LoginJoinFormModel {
  identifier: string;
  password: string;
}

export interface ActivateInviteFormModel {
  fullName: string;
  password: string;
}

