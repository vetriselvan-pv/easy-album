export type UserRole = 'photographer' | 'customer' | 'super_admin';
export type RegisterRole = 'photographer' | 'customer';
export type SignInMethod = 'password' | 'otp';

export interface AuthUser {
  id: string;
  email?: string;
  phoneNumber?: string;
  fullName?: string;
  studioName?: string;
  role: UserRole;
  mustChangePassword?: boolean;
}

export interface AuthResponse {
  message?: string;
  token: string;
  user: AuthUser;
}

export interface SendOtpResponse {
  message: string;
  phoneNumber: string;
  expiresIn: number;
  resendIn: number;
  delivered: boolean;
  devOtp?: string;
}

export interface RegisterRequest {
  email?: string;
  phoneNumber?: string;
  password: string;
  fullName?: string;
  studioName?: string;
  role: RegisterRole;
}

export interface PasswordLoginFormModel {
  identifier: string;
  password: string;
}

export interface RegisterFormModel {
  studioName: string;
  fullName: string;
  phoneNumber: string;
  email: string;
  password: string;
}
