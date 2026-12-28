import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { getApiBaseUrl } from '../api.config';
import type {
  AppNotificationItem,
  NotificationsResponse,
} from '../model/notification.model';

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);

  readonly items = signal<AppNotificationItem[]>([]);
  readonly unreadCount = signal(0);

  async refresh(): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.get<NotificationsResponse>(`${getApiBaseUrl()}/notifications`),
      );
      this.items.set(res.notifications ?? []);
      this.unreadCount.set(res.unreadCount ?? 0);
    } catch {
      // Keep UI usable even if notification polling fails transiently.
    }
  }

  async markAllRead(): Promise<void> {
    await firstValueFrom(
      this.http.post<{ unreadCount: number }>(`${getApiBaseUrl()}/notifications/read-all`, {}),
    );
    const now = new Date().toISOString();
    this.items.update((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    this.unreadCount.set(0);
  }
}
