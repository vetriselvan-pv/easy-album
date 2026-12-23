import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  AppNotification,
  AppNotificationType,
} from '../models/AppNotification';

export interface SerializedAppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  eventId?: string;
  shootId?: string;
  readAt?: string | null;
  createdAt: string;
}

type Subscriber = (payload: SerializedAppNotification) => void;

const subscribersByUser = new Map<string, Set<Subscriber>>();

export function serializeNotification(doc: {
  _id: { toString(): string };
  type: AppNotificationType;
  title: string;
  body: string;
  eventId?: { toString(): string } | null;
  shootId?: { toString(): string } | null;
  readAt?: Date | null;
  createdAt?: Date;
}): SerializedAppNotification {
  return {
    id: doc._id.toString(),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    eventId: doc.eventId ? doc.eventId.toString() : undefined,
    shootId: doc.shootId ? doc.shootId.toString() : undefined,
    readAt: doc.readAt ? doc.readAt.toISOString() : null,
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
  };
}

export interface CreateAppNotificationInput {
  recipientUserId: mongoose.Types.ObjectId | string;
  recipientRole: 'photographer' | 'customer' | 'super_admin';
  type: AppNotificationType;
  title: string;
  body: string;
  eventId?: mongoose.Types.ObjectId | string;
  shootId?: mongoose.Types.ObjectId | string;
}

export const appNotificationService = {
  isEnabled(): boolean {
    return env.INAPP_NOTIFICATION_ENABLED;
  },

  subscribe(userId: string, listener: Subscriber): () => void {
    const existing = subscribersByUser.get(userId) ?? new Set<Subscriber>();
    existing.add(listener);
    subscribersByUser.set(userId, existing);

    return () => {
      const current = subscribersByUser.get(userId);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) {
        subscribersByUser.delete(userId);
      }
    };
  },

  publish(userId: string, payload: SerializedAppNotification) {
    const listeners = subscribersByUser.get(userId);
    if (!listeners) return;
    for (const listener of listeners) {
      try {
        listener(payload);
      } catch (err) {
        console.warn('[app-notifications] SSE listener failed:', (err as Error).message);
      }
    }
  },

  async notifySafe(
    input: CreateAppNotificationInput,
  ): Promise<SerializedAppNotification | null> {
    if (!this.isEnabled()) return null;
    try {
      const doc = await AppNotification.create({
        recipientUserId: input.recipientUserId,
        recipientRole: input.recipientRole,
        type: input.type,
        title: input.title,
        body: input.body,
        eventId: input.eventId,
        shootId: input.shootId,
      });

      const payload = serializeNotification(doc);
      this.publish(input.recipientUserId.toString(), payload);
      return payload;
    } catch (error) {
      console.warn('[app-notifications] notifySafe failed:', (error as Error).message);
      return null;
    }
  },
};
