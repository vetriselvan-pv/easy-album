import mongoose, { Document, Schema } from 'mongoose';

export const eventServices = ['CAMERA', 'CANDID', 'DRONE', 'VIDEO'] as const;

export type EventService = (typeof eventServices)[number];

export interface IEvent extends Document {
  photographerId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  eventName?: string;
  eventDate: Date;
  eventContact: string;
  alternatePhone?: string;
  feeAmount: number;
  eventLocation: string;
  services: EventService[];
  notes?: string;
  joinTokenHash?: string;
  joinExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EventSchema = new Schema<IEvent>(
  {
    photographerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    eventName: { type: String, trim: true, maxlength: 160 },
    eventDate: { type: Date, required: true },
    eventContact: { type: String, required: true, trim: true, maxlength: 120 },
    alternatePhone: { type: String, trim: true, maxlength: 30 },
    feeAmount: { type: Number, default: 0, min: 0 },
    eventLocation: { type: String, required: true, trim: true, maxlength: 200 },
    services: { type: [String], enum: eventServices, default: [] },
    notes: { type: String, trim: true, maxlength: 2000 },
    joinTokenHash: { type: String, select: false },
    joinExpiresAt: { type: Date, select: false },
  },
  { timestamps: true },
);

EventSchema.index({ photographerId: 1, eventDate: 1 });

export const Event = mongoose.model<IEvent>('Event', EventSchema);
