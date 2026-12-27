import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import {
  AuthResponse,
  AuthUser,
  InviteInfoResponse,
  JoinLinkInfoResponse,
  LoginRequest,
  RegisterRequest,
  SendOtpResponse,
  SetPasswordJoinResponse,
  UserRole,
} from '../model/auth.model';
import { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../constant/auth.constant';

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
    return typeof chrome !== 'undefined' && !!chrome.storage?.session;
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
        chrome.storage.session.get(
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

    this.token = this.normalizeToken(sessionStorage.getItem(TOKEN_STORAGE_KEY));
    const rawUser = sessionStorage.getItem(USER_STORAGE_KEY);
    if (rawUser) {
      try {
        this.currentUser.set(JSON.parse(rawUser) as AuthUser);
      } catch {
        sessionStorage.removeItem(USER_STORAGE_KEY);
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

    return this.http
      .post<AuthResponse>(`${this.authBaseUrl}/register`, body)
      .pipe(tap((res) => this.saveSession(res)));
  }

  login(payload: LoginRequest): Observable<AuthResponse> {
    const rawIdentifier = (payload.identifier ?? payload.email ?? payload.phoneNumber ?? '').trim();
    const body = rawIdentifier.includes('@')
      ? { email: rawIdentifier, password: payload.password }
      : { identifier: rawIdentifier, password: payload.password };

    return this.http
      .post<AuthResponse>(`${this.authBaseUrl}/login`, body)
      .pipe(tap((res) => this.saveSession(res)));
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

  acceptInvite(inviteToken: string, password: string, fullName?: string): Observable<AuthResponse> {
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

  verifyWhatsAppOtp(phoneNumber: string, otp: string, fullName?: string): Observable<AuthResponse> {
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
      chrome.storage.session.set({ [USER_STORAGE_KEY]: res.user });
    } else {
      sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    }
  }

  setToken(token: string) {
    this.sessionMutationVersion++;
    this.sessionLoaded = true;
    const normalized = this.normalizeToken(token);
    this.token = normalized;
    if (this.hasChromeStorage()) {
      if (normalized) {
        chrome.storage.session.set({ [TOKEN_STORAGE_KEY]: normalized });
      } else {
        chrome.storage.session.remove([TOKEN_STORAGE_KEY]);
      }
    } else {
      if (normalized) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, normalized);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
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
      chrome.storage.session.remove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY]);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      sessionStorage.removeItem(USER_STORAGE_KEY);
    }
  }

  isLoggedIn(): boolean {
    if (!this.token) return false;
    if (this.isTokenExpired(this.token)) {
      this.logout();
      return false;
    }
    return true;
  }

  private decodeTokenClaims(
    token: string | null,
  ): { role?: string; scope?: string; exp?: number } | null {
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

  private isTokenExpired(token: string): boolean {
    const claims = this.decodeTokenClaims(token);
    if (!claims || typeof claims.exp !== 'number') {
      return false;
    }
    return Date.now() >= claims.exp * 1000;
  }

  private decodeRoleFromToken(token: string | null): UserRole | null {
    const claims = this.decodeTokenClaims(token);
    if (!claims) return null;
    const role = claims.role ?? claims.scope;
    return role === 'super_admin' || role === 'photographer' || role === 'customer' ? role : null;
  }

  userRole(): UserRole | null {
    if (!this.isLoggedIn()) return null;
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
