import mongoose, { Document, Schema } from 'mongoose';

export interface IClient extends Document {
  photographerId: mongoose.Types.ObjectId;
  customerUserId?: mongoose.Types.ObjectId;
  name: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
  normalizedPhone?: string;
  loginEnabled: boolean;
  inviteTokenHash?: string;
  inviteExpiresAt?: Date;
  inviteEventId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const ClientSchema = new Schema<IClient>(
  {
    photographerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customerUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    address: { type: String, trim: true, maxlength: 300 },
    phoneNumber: { type: String, trim: true, maxlength: 30 },
    normalizedPhone: { type: String, trim: true, maxlength: 20 },
    loginEnabled: { type: Boolean, default: false },
    inviteTokenHash: { type: String, select: false },
    inviteExpiresAt: { type: Date, select: false },
    inviteEventId: { type: Schema.Types.ObjectId, ref: 'Event' },
  },
  { timestamps: true },
);

ClientSchema.index({ photographerId: 1, name: 1 });
// Prevent one photographer from duplicating the same mobile number while allowing different photographers to share it.
ClientSchema.index(
  { photographerId: 1, normalizedPhone: 1 },
  { unique: true, partialFilterExpression: { normalizedPhone: { $type: 'string' } } },
);

export const Client = mongoose.model<IClient>('Client', ClientSchema);
