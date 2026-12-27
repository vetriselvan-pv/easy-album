import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { getApiBaseUrl } from './api.config';

export type UserRole = 'super_admin' | 'photographer' | 'customer';

export interface AuthUser {
  id: string;
  fullName?: string;
  studioName?: string;
  email?: string;
  phoneNumber?: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface SendOtpResponse {
  sent: boolean;
  delivered: boolean;
  status: string;
  phoneNumber: string;
  expiresIn: number;
  devOtp?: string;
}

const TOKEN_KEY = 'jwtToken';
const USER_KEY = 'authUser';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private token: string | null = null;
  readonly currentUser = signal<AuthUser | null>(null);

  constructor() {
    this.token = this.normalizeToken(sessionStorage.getItem(TOKEN_KEY));
    const rawUser = sessionStorage.getItem(USER_KEY);
    if (rawUser) {
      try {
        this.currentUser.set(JSON.parse(rawUser) as AuthUser);
      } catch {
        sessionStorage.removeItem(USER_KEY);
      }
    }
  }

  private normalizeToken(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;
    return trimmed;
  }

  private saveSession(res: AuthResponse) {
    this.token = this.normalizeToken(res.token);
    if (this.token) {
      sessionStorage.setItem(TOKEN_KEY, this.token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
    sessionStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.currentUser.set(res.user);
  }

  login(identifier: string, password: string): Observable<AuthResponse> {
    const raw = identifier.trim();
    const body = raw.includes('@') ? { email: raw, password } : { identifier: raw, password };
    return this.http
      .post<AuthResponse>(`${getApiBaseUrl()}/auth/login`, body)
      .pipe(tap((res) => this.saveSession(res)));
  }

  sendOtp(phoneNumber: string): Observable<SendOtpResponse> {
    return this.http.post<SendOtpResponse>(`${getApiBaseUrl()}/auth/whatsapp/send-otp`, {
      phoneNumber: phoneNumber.trim(),
    });
  }

  verifyOtp(phoneNumber: string, otp: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${getApiBaseUrl()}/auth/whatsapp/verify-otp`, {
        phoneNumber: phoneNumber.trim(),
        otp: otp.trim(),
      })
      .pipe(tap((res) => this.saveSession(res)));
  }

  getToken(): string | null {
    return this.token;
  }

  logout() {
    this.token = null;
    this.currentUser.set(null);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  }

  private decodeClaims(token: string | null): { role?: string; scope?: string; exp?: number } | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const normalized = parts[1].replaceAll('-', '+').replaceAll('_', '/');
      const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
      return JSON.parse(atob(padded)) as { role?: string; scope?: string; exp?: number };
    } catch {
      return null;
    }
  }

  isLoggedIn(): boolean {
    if (!this.token) return false;
    const claims = this.decodeClaims(this.token);
    if (claims && typeof claims.exp === 'number' && Date.now() >= claims.exp * 1000) {
      this.logout();
      return false;
    }
    return true;
  }

  userRole(): UserRole | null {
    if (!this.isLoggedIn()) return null;
    const stored = this.currentUser()?.role;
    if (stored) return stored;
    const claims = this.decodeClaims(this.token);
    const role = claims?.role ?? claims?.scope;
    return role === 'super_admin' || role === 'photographer' || role === 'customer'
      ? role
      : 'photographer';
  }

  isSuperAdmin(): boolean {
    return this.userRole() === 'super_admin';
  }

  isCustomer(): boolean {
    return this.userRole() === 'customer';
  }

  homeRoute(): string {
    if (!this.isLoggedIn()) return '/login';
    return this.isCustomer() ? '/customer/events' : '/studio/events';
  }
}
