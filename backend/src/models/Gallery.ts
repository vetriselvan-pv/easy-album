import mongoose, { Schema, Document } from 'mongoose';

export interface IGallery extends Document {
  photographerId: mongoose.Types.ObjectId;
  clientName?: string;
  clientEmail?: string;
  eventDate?: Date;
  albumLimit: number;
  accessToken: string;
  isSubmitted: boolean;
  createdAt: Date;
}

const GallerySchema: Schema = new Schema({
  photographerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  clientName: { type: String },
  clientEmail: { type: String },
  eventDate: { type: Date },
  albumLimit: { type: Number, default: 50 },
  accessToken: { type: String, required: true, unique: true }, // UUID
  isSubmitted: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

export const Gallery = mongoose.model<IGallery>('Gallery', GallerySchema);
