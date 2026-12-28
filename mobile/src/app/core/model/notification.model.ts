export interface AppNotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  eventId?: string;
  readAt?: string;
  createdAt: string;
}

export interface NotificationsResponse {
  unreadCount: number;
  notifications: AppNotificationItem[];
}
