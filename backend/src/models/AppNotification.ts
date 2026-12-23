import mongoose, { Document, Schema } from 'mongoose';

export const appNotificationTypes = [
  'EVENT_SCHEDULED',
  'CUSTOMER_JOINED_EVENT',
  'SELECTIONS_SUBMITTED',
  'GALLERY_OPENED',
  'GALLERY_PAID',
  'CLIENT_INVITE',
  'EVENT_JOIN_LINK',
] as const;

export type AppNotificationType = (typeof appNotificationTypes)[number];

export interface IAppNotification extends Document {
  recipientUserId: mongoose.Types.ObjectId;
  recipientRole: 'photographer' | 'customer' | 'super_admin';
  type: AppNotificationType;
  title: string;
  body: string;
  eventId?: mongoose.Types.ObjectId;
  shootId?: mongoose.Types.ObjectId;
  readAt?: Date;
  createdAt: Date;
}

const AppNotificationSchema = new Schema<IAppNotification>(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientRole: {
      type: String,
      enum: ['photographer', 'customer', 'super_admin'],
      required: true,
    },
    type: { type: String, enum: appNotificationTypes, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event' },
    shootId: { type: Schema.Types.ObjectId, ref: 'Shoot' },
    readAt: { type: Date },
  },
  { timestamps: true },
);

AppNotificationSchema.index({ recipientUserId: 1, createdAt: -1 });
AppNotificationSchema.index({ recipientUserId: 1, readAt: 1 });

export const AppNotification = mongoose.model<IAppNotification>(
  'AppNotification',
  AppNotificationSchema,
);
