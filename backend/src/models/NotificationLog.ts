import mongoose, { Document, Schema } from 'mongoose';

export const notificationEventTypes = [
  'OTP_LOGIN',
  'EVENT_SCHEDULED',
  'CLIENT_INVITE',
  'EVENT_JOIN_LINK',
  'GALLERY_OPENED',
  'GALLERY_PAID',
  'CUSTOMER_JOINED_EVENT',
  'SELECTIONS_SUBMITTED',
] as const;

export type NotificationEventType = (typeof notificationEventTypes)[number];

export interface INotificationLog extends Document {
  recipientPhone: string;
  recipientRole: 'customer' | 'photographer';
  eventType: NotificationEventType;
  message: string;
  status: 'SENT' | 'LOGGED' | 'FAILED';
  providerMessageId?: string;
  error?: string;
  photographerId?: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  shootId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const NotificationLogSchema = new Schema<INotificationLog>(
  {
    recipientPhone: { type: String, required: true, index: true },
    recipientRole: { type: String, enum: ['customer', 'photographer'], required: true },
    eventType: { type: String, enum: notificationEventTypes, required: true, index: true },
    message: { type: String, required: true },
    status: { type: String, enum: ['SENT', 'LOGGED', 'FAILED'], required: true },
    providerMessageId: { type: String },
    error: { type: String },
    photographerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    shootId: { type: Schema.Types.ObjectId, ref: 'Shoot' },
  },
  { timestamps: true },
);

NotificationLogSchema.index({ createdAt: -1 });

export const NotificationLog = mongoose.model<INotificationLog>(
  'NotificationLog',
  NotificationLogSchema,
);
