import mongoose, { Schema, Document } from 'mongoose';

export const shootStatuses = [
  'DRAFT',
  'SELECTION_OPEN',
  'SELECTION_SUBMITTED',
  'ALBUM_PROOF_READY',
  'ALBUM_HARDCOPY_READY',
  'HANDOVER_TO_CLIENT',
  'APPROVED',
  'PAID',
] as const;

export type ShootStatus = (typeof shootStatuses)[number];

export interface IShoot extends Document {
  photographerId: mongoose.Types.ObjectId;
  clientId?: mongoose.Types.ObjectId;
  eventId?: mongoose.Types.ObjectId;
  clientName: string;
  title: string;
  pinHash: string;
  shareToken: string;
  selectionLimit: number;
  expiresAt: Date;
  status: ShootStatus;
  createdAt: Date;
  updatedAt: Date;
}

const ShootSchema = new Schema<IShoot>(
  {
    photographerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', index: true },
    clientName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    pinHash: { type: String, required: true, select: false },
    shareToken: { type: String, required: true, unique: true, select: false },
    selectionLimit: { type: Number, required: true, min: 1, default: 50 },
    expiresAt: { type: Date, required: true },
    status: { type: String, enum: shootStatuses, default: 'DRAFT', required: true },
  },
  { timestamps: true },
);

export const Shoot = mongoose.model<IShoot>('Shoot', ShootSchema);