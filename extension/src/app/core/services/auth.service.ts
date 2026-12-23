import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL } from '../api.config';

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

const TOKEN_STORAGE_KEY = 'jwtToken';
const USER_STORAGE_KEY = 'authUser';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private http = inject(HttpClient);
  private readonly authBaseUrl = `${API_BASE_URL}/auth`;
  private token: string | null = null;
  private sessionLoaded = false;
  private sessionMutationVersion = 0;
  private readonly sessionReady: Promise<void>;

  readonly currentUser = signal<AuthUser | null>(null);

  constructor() {
    this.sessionReady = this.loadSession();
  }

  private hasChromeStorage(): boolean {
    return typeof chrome !== 'undefined' && !!chrome.storage?.local;
  }

  private normalizeToken(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return null;
    return trimmed;
  }

  private loadSession(): Promise<void> {
    if (this.hasChromeStorage()) {
      const startVersion = this.sessionMutationVersion;
      return new Promise<void>((resolve) => {
        chrome.storage.local.get(
          [TOKEN_STORAGE_KEY, USER_STORAGE_KEY],
          (result: Record<string, unknown>) => {
            if (this.sessionMutationVersion === startVersion) {
              this.token = this.normalizeToken(result[TOKEN_STORAGE_KEY]);
              const storedUser = result[USER_STORAGE_KEY];
              if (storedUser && typeof storedUser === 'object') {
                this.currentUser.set(storedUser as AuthUser);
              }
            }
            this.sessionLoaded = true;
            resolve();
          },
        );
      });
    }

    this.token = this.normalizeToken(localStorage.getItem(TOKEN_STORAGE_KEY));
    const rawUser = localStorage.getItem(USER_STORAGE_KEY);
    if (rawUser) {
      try {
        this.currentUser.set(JSON.parse(rawUser) as AuthUser);
      } catch {
        localStorage.removeItem(USER_STORAGE_KEY);
      }
    }
    this.sessionLoaded = true;
    return Promise.resolve();
  }

  isSessionLoaded(): boolean {
    return this.sessionLoaded;
  }

  ensureSessionLoaded(): Promise<void> {
    return this.sessionReady;
  }

  register(payload: RegisterRequest): Observable<AuthResponse> {
    const trimmedName = payload.fullName?.trim();
    const trimmedStudio = payload.studioName?.trim();
    const trimmedEmail = payload.email?.trim();
    const trimmedPhone = payload.phoneNumber?.trim();
    const body: RegisterRequest = {
      ...(trimmedEmail ? { email: trimmedEmail } : {}),
      ...(trimmedPhone ? { phoneNumber: trimmedPhone } : {}),
      password: payload.password,
      ...(trimmedName ? { fullName: trimmedName } : {}),
      ...(trimmedStudio ? { studioName: trimmedStudio } : {}),
      ...(payload.role ? { role: payload.role } : {}),
    };

    return this.http.post<AuthResponse>(`${this.authBaseUrl}/register`, body).pipe(
      tap((res) => this.saveSession(res)),
    );
  }

  login(payload: LoginRequest): Observable<AuthResponse> {
    const rawIdentifier = (payload.identifier ?? payload.email ?? payload.phoneNumber ?? '').trim();
    const body = rawIdentifier.includes('@')
      ? { email: rawIdentifier, password: payload.password }
      : { identifier: rawIdentifier, password: payload.password };

    return this.http.post<AuthResponse>(`${this.authBaseUrl}/login`, body).pipe(
      tap((res) => this.saveSession(res)),
    );
  }

  getInviteInfo(inviteToken: string): Observable<InviteInfoResponse> {
    return this.http.get<InviteInfoResponse>(
      `${this.authBaseUrl}/invite/${encodeURIComponent(inviteToken)}`,
    );
  }

  getJoinLinkInfo(joinToken: string): Observable<JoinLinkInfoResponse> {
    return this.http.get<JoinLinkInfoResponse>(
      `${this.authBaseUrl}/join/${encodeURIComponent(joinToken)}`,
    );
  }

  acceptInvite(
    inviteToken: string,
    password: string,
    fullName?: string,
  ): Observable<AuthResponse> {
    const trimmedName = fullName?.trim();
    return this.http
      .post<AuthResponse>(`${this.authBaseUrl}/accept-invite`, {
        inviteToken,
        password,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      })
      .pipe(tap((res) => this.saveSession(res)));
  }

  setPasswordFromInvite(
    inviteToken: string,
    defaultPassword: string,
    newPassword: string,
    fullName?: string,
  ): Observable<SetPasswordJoinResponse> {
    const trimmedName = fullName?.trim();
    return this.http
      .post<SetPasswordJoinResponse>(`${this.authBaseUrl}/invite/set-password`, {
        inviteToken,
        defaultPassword,
        newPassword,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      })
      .pipe(tap((res) => this.saveSession(res)));
  }

  setPasswordFromJoin(
    joinToken: string,
    defaultPassword: string,
    newPassword: string,
    fullName?: string,
  ): Observable<SetPasswordJoinResponse> {
    const trimmedName = fullName?.trim();
    return this.http
      .post<SetPasswordJoinResponse>(`${this.authBaseUrl}/join/set-password`, {
        joinToken,
        defaultPassword,
        newPassword,
        ...(trimmedName ? { fullName: trimmedName } : {}),
      })
      .pipe(tap((res) => this.saveSession(res)));
  }

  sendWhatsAppOtp(phoneNumber: string): Observable<SendOtpResponse> {
    return this.http.post<SendOtpResponse>(`${this.authBaseUrl}/whatsapp/send-otp`, {
      phoneNumber: phoneNumber.trim(),
    });
  }

  verifyWhatsAppOtp(
    phoneNumber: string,
    otp: string,
    fullName?: string,
  ): Observable<AuthResponse> {
    const trimmedName = fullName?.trim();
    return this.http
      .post<AuthResponse>(`${this.authBaseUrl}/whatsapp/verify-otp`, {
        phoneNumber: phoneNumber.trim(),
        otp: otp.trim(),
        ...(trimmedName ? { fullName: trimmedName } : {}),
      })
      .pipe(tap((res) => this.saveSession(res)));
  }

  private saveSession(res: AuthResponse) {
    this.setToken(res.token);
    this.currentUser.set(res.user);
    if (this.hasChromeStorage()) {
      chrome.storage.local.set({ [USER_STORAGE_KEY]: res.user });
    } else {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    }
  }

  setToken(token: string) {
    this.sessionMutationVersion++;
    this.sessionLoaded = true;
    const normalized = this.normalizeToken(token);
    this.token = normalized;
    if (this.hasChromeStorage()) {
      if (normalized) {
        chrome.storage.local.set({ [TOKEN_STORAGE_KEY]: normalized });
      } else {
        chrome.storage.local.remove([TOKEN_STORAGE_KEY]);
      }
    } else {
      if (normalized) {
        localStorage.setItem(TOKEN_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  }

  getToken(): string | null {
    return this.token;
  }

  logout() {
    this.sessionMutationVersion++;
    this.sessionLoaded = true;
    this.token = null;
    this.currentUser.set(null);
    if (this.hasChromeStorage()) {
      chrome.storage.local.remove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY]);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }

  isLoggedIn(): boolean {
    return !!this.token;
  }

  private decodeRoleFromToken(token: string | null): UserRole | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const normalized = parts[1].replaceAll('-', '+').replaceAll('_', '/');
      const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
      const claims = JSON.parse(atob(padded)) as { role?: string; scope?: string };
      const role = claims.role ?? claims.scope;
      return role === 'super_admin' || role === 'photographer' || role === 'customer' ? role : null;
    } catch {
      return null;
    }
  }

  userRole(): UserRole | null {
    if (!this.token) return null;
    return this.currentUser()?.role ?? this.decodeRoleFromToken(this.token) ?? 'photographer';
  }

  isSuperAdmin(): boolean {
    return this.userRole() === 'super_admin';
  }

  isPhotographer(): boolean {
    return this.userRole() === 'photographer';
  }

  isCustomer(): boolean {
    return this.userRole() === 'customer';
  }

  getHomeRoute(): string {
    if (!this.isLoggedIn()) return '/login';
    return this.isCustomer() ? '/customer/events' : '/dashboard';
  }
}
