import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';

export type AppNotificationType =
  | 'EVENT_SCHEDULED'
  | 'CUSTOMER_JOINED_EVENT'
  | 'SELECTIONS_SUBMITTED'
  | 'GALLERY_OPENED'
  | 'GALLERY_PAID'
  | 'CLIENT_INVITE'
  | 'EVENT_JOIN_LINK';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  eventId?: string;
  shootId?: string;
  readAt?: string | null;
  createdAt: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  notifications: AppNotification[];
}

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private api = inject(ApiService);
  private authService = inject(AuthService);

  private eventSource: EventSource | null = null;
  private activeToken: string | null = null;

  readonly notifications = signal<AppNotification[]>([]);
  readonly unreadCount = signal(0);
  readonly permission = signal<NotificationPermissionState>(this.detectPermission());
  readonly isConnected = signal(false);

  private hasChromeNotifications(): boolean {
    return typeof chrome !== 'undefined' && typeof chrome.notifications?.create === 'function';
  }

  private detectPermission(): NotificationPermissionState {
    if (this.hasChromeNotifications()) {
      return 'granted';
    }
    if (typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  }

  async connect(): Promise<void> {
    await this.authService.ensureSessionLoaded();
    const token = this.authService.getToken();
    if (!token) {
      this.disconnect();
      return;
    }

    if (this.activeToken === token && this.eventSource) {
      return;
    }

    this.disconnect();
    this.activeToken = token;
    this.permission.set(this.detectPermission());

    await this.loadNotifications();
    this.openStream(token);
  }

  async loadNotifications(): Promise<void> {
    if (!this.authService.getToken()) return;
    try {
      const res = await firstValueFrom(this.api.get<NotificationsResponse>('/notifications'));
      this.notifications.set(res.notifications ?? []);
      this.unreadCount.set(res.unreadCount ?? 0);
    } catch {
      // Non-blocking: UI remains usable if notification fetch fails transiently.
    }
  }

  private openStream(token: string) {
    if (typeof EventSource === 'undefined') {
      return;
    }

    const url = `${API_BASE_URL}/notifications/stream?token=${encodeURIComponent(token)}`;
    const source = new EventSource(url);
    this.eventSource = source;

    source.onopen = () => {
      if (this.eventSource === source) {
        this.isConnected.set(true);
      }
    };

    source.onerror = () => {
      if (this.eventSource === source) {
        this.isConnected.set(false);
      }
    };

    source.addEventListener('notification', (event: MessageEvent<string>) => {
      try {
        const item = JSON.parse(event.data) as AppNotification;
        this.handleIncoming(item);
      } catch {
        // Ignore malformed payloads.
      }
    });
  }

  private handleIncoming(item: AppNotification) {
    const existing = this.notifications();
    if (existing.some((n) => n.id === item.id)) {
      return;
    }
    this.notifications.set([item, ...existing].slice(0, 50));
    if (!item.readAt) {
      this.unreadCount.update((count) => count + 1);
    }
    this.showNativeNotification(item);
  }

  private showNativeNotification(item: AppNotification) {
    if (this.hasChromeNotifications()) {
      chrome.notifications.create(`easy-album-${item.id}`, {
        type: 'basic',
        title: item.title,
        message: item.body,
        iconUrl:
          'data:image/svg+xml,' +
          encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#800020"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="24" font-weight="700">EA</text></svg>',
          ),
      });
      return;
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(item.title, { body: item.body });
      } catch {
        // Ignore environments that restrict Notification constructor.
      }
    }
  }

  async requestBrowserPermission(): Promise<NotificationPermissionState> {
    if (this.hasChromeNotifications()) {
      this.permission.set('granted');
      return 'granted';
    }
    if (typeof Notification === 'undefined') {
      this.permission.set('unsupported');
      return 'unsupported';
    }
    const result = await Notification.requestPermission();
    this.permission.set(result);
    return result;
  }

  async markAsRead(notificationId: string): Promise<void> {
    const target = this.notifications().find((n) => n.id === notificationId);
    if (!target || target.readAt) {
      return;
    }

    const now = new Date().toISOString();
    this.notifications.update((items) =>
      items.map((item) => (item.id === notificationId ? { ...item, readAt: now } : item)),
    );
    this.unreadCount.update((count) => Math.max(0, count - 1));

    try {
      const updated = await firstValueFrom(
        this.api.patch<AppNotification>(`/notifications/${encodeURIComponent(notificationId)}/read`, {}),
      );
      this.notifications.update((items) =>
        items.map((item) => (item.id === notificationId ? { ...item, ...updated } : item)),
      );
    } catch {
      // Revert optimistic update on failure.
      this.notifications.update((items) =>
        items.map((item) => (item.id === notificationId ? { ...item, readAt: null } : item)),
      );
      this.unreadCount.update((count) => count + 1);
    }
  }

  async markAllAsRead(): Promise<void> {
    if (this.unreadCount() === 0) return;

    const previous = this.notifications();
    const prevCount = this.unreadCount();
    const now = new Date().toISOString();
    this.notifications.update((items) =>
      items.map((item) => (item.readAt ? item : { ...item, readAt: now })),
    );
    this.unreadCount.set(0);

    try {
      await firstValueFrom(this.api.post<{ unreadCount: number }>('/notifications/read-all', {}));
    } catch {
      this.notifications.set(previous);
      this.unreadCount.set(prevCount);
    }
  }

  resolveRoute(item: AppNotification): string[] {
    if (this.authService.isCustomer()) {
      if (item.eventId) {
        return ['/customer/events', item.eventId, 'photos'];
      }
      return ['/customer/events'];
    }

    switch (item.type) {
      case 'CUSTOMER_JOINED_EVENT':
      case 'EVENT_SCHEDULED':
      case 'EVENT_JOIN_LINK':
        return item.eventId ? ['/dashboard/events', item.eventId, 'photos'] : ['/dashboard/events'];
      case 'SELECTIONS_SUBMITTED':
      case 'GALLERY_OPENED':
      case 'GALLERY_PAID':
        return item.eventId ? ['/dashboard/events', item.eventId, 'photos'] : ['/dashboard'];
      case 'CLIENT_INVITE':
        return ['/dashboard/clients'];
      default:
        return ['/dashboard'];
    }
  }

  disconnect() {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    this.activeToken = null;
    this.isConnected.set(false);
    this.notifications.set([]);
    this.unreadCount.set(0);
  }
}
