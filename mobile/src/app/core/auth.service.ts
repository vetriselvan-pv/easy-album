import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from './api.config';
import type {
  AuthResponse,
  AuthUser,
  RegisterRequest,
  SendOtpResponse,
} from './model/auth.model';

export const TOKEN_STORAGE_KEY = 'jwtToken';
export const USER_STORAGE_KEY = 'authUser';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function isJwtExpired(token: string | null): boolean {
  if (!token) return true;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload['exp'] !== 'number') return false;
  return payload['exp'] * 1000 <= Date.now();
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenSignal = signal<string | null>(this.readToken());
  private readonly userSignal = signal<AuthUser | null>(this.readUser());

  readonly token = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => {
    const token = this.tokenSignal();
    return Boolean(token && !isJwtExpired(token));
  });

  private readToken(): string | null {
    try {
      const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
      if (token && isJwtExpired(token)) {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        sessionStorage.removeItem(USER_STORAGE_KEY);
        return null;
      }
      return token;
    } catch {
      return null;
    }
  }

  private readUser(): AuthUser | null {
    try {
      const raw = sessionStorage.getItem(USER_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }

  applySession(res: AuthResponse): void {
    sessionStorage.setItem(TOKEN_STORAGE_KEY, res.token);
    sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    this.tokenSignal.set(res.token);
    this.userSignal.set(res.user);
  }

  private saveSession(res: AuthResponse): void {
    this.applySession(res);
  }

  hasValidSession(): boolean {
    const token = this.readToken();
    if (!token) {
      if (this.tokenSignal() !== null || this.userSignal() !== null) {
        this.tokenSignal.set(null);
        this.userSignal.set(null);
      }
      return false;
    }
    return true;
  }

  async login(identifier: string, password: string): Promise<AuthResponse> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${getApiBaseUrl()}/auth/login`, {
        identifier: identifier.trim(),
        password,
      }),
    );
    this.saveSession(res);
    return res;
  }

  async register(payload: RegisterRequest): Promise<AuthResponse> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${getApiBaseUrl()}/auth/register`, payload),
    );
    this.saveSession(res);
    return res;
  }

  async sendWhatsappOtp(phoneNumber: string): Promise<SendOtpResponse> {
    return firstValueFrom(
      this.http.post<SendOtpResponse>(`${getApiBaseUrl()}/auth/whatsapp/send-otp`, {
        phoneNumber: phoneNumber.trim(),
      }),
    );
  }

  async verifyWhatsappOtp(
    phoneNumber: string,
    otp: string,
    fullName?: string,
  ): Promise<AuthResponse> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(`${getApiBaseUrl()}/auth/whatsapp/verify-otp`, {
        phoneNumber: phoneNumber.trim(),
        otp: otp.trim(),
        fullName: fullName?.trim() || undefined,
      }),
    );
    this.saveSession(res);
    return res;
  }

  logout(): void {
    try {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
    this.tokenSignal.set(null);
    this.userSignal.set(null);
  }
}
