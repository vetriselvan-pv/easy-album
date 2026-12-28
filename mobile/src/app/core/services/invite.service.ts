import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  ClientInvitePreviewResponse,
  InviteMode,
  InvitePreview,
  InviteSetPasswordResponse,
  JoinEventPreviewResponse,
  JoinLinkActionResponse,
} from '../model/invite.model';

@Injectable({ providedIn: 'root' })
export class InviteService {
  private readonly http = inject(HttpClient);

  async fetchPreview(mode: InviteMode, token: string): Promise<InvitePreview> {
    if (mode === 'join') {
      const res = await firstValueFrom(
        this.http.get<JoinEventPreviewResponse>(`${getApiBaseUrl()}/auth/join/${token}`),
      );
      return {
        mode: 'join',
        studioName: res.studioName,
        eventName: res.eventName,
        eventDate: res.eventDate,
        eventLocation: res.eventLocation,
        clientName: res.clientName,
        phoneDisplay: res.phoneHint,
        existingAccount: res.existingAccount,
        mustChangePassword: res.mustChangePassword,
        hasAccount: res.existingAccount || res.mustChangePassword,
      };
    }

    const res = await firstValueFrom(
      this.http.get<ClientInvitePreviewResponse>(`${getApiBaseUrl()}/auth/invite/${token}`),
    );
    return {
      mode: 'invite',
      studioName: res.studioName,
      eventName: res.event?.eventName,
      eventDate: res.event?.eventDate,
      eventLocation: res.event?.eventLocation,
      clientName: res.clientName,
      phoneDisplay: res.phoneNumber || res.email,
      existingAccount: res.existingAccount,
      mustChangePassword: res.mustChangePassword,
      hasAccount: res.hasAccount,
    };
  }

  setPassword(
    mode: InviteMode,
    token: string,
    defaultPassword: string,
    newPassword: string,
    fullName?: string,
  ): Promise<InviteSetPasswordResponse> {
    const endpoint = mode === 'join' ? '/auth/join/set-password' : '/auth/invite/set-password';
    const tokenKey = mode === 'join' ? 'joinToken' : 'inviteToken';
    return firstValueFrom(
      this.http.post<InviteSetPasswordResponse>(`${getApiBaseUrl()}${endpoint}`, {
        [tokenKey]: token,
        defaultPassword,
        newPassword,
        fullName: fullName?.trim() || undefined,
      }),
    );
  }

  acceptInvite(
    inviteToken: string,
    password: string,
    fullName?: string,
  ): Promise<InviteSetPasswordResponse> {
    return firstValueFrom(
      this.http.post<InviteSetPasswordResponse>(`${getApiBaseUrl()}/auth/accept-invite`, {
        inviteToken,
        password,
        fullName: fullName?.trim() || undefined,
      }),
    );
  }

  linkAuthenticated(mode: InviteMode, token: string): Promise<JoinLinkActionResponse> {
    const endpoint = mode === 'join' ? '/customer/join-event' : '/customer/link-invite';
    const tokenKey = mode === 'join' ? 'joinToken' : 'inviteToken';
    return firstValueFrom(
      this.http.post<JoinLinkActionResponse>(`${getApiBaseUrl()}${endpoint}`, {
        [tokenKey]: token,
      }),
    );
  }
}
