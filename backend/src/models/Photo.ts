import mongoose, { Schema, Document } from 'mongoose';

export interface IPhoto extends Document {
  galleryId: mongoose.Types.ObjectId;
  thumbnailKey: string;
  previewKey: string;
  originalKey: string;
  fileName?: string;
  sortOrder?: number;
  createdAt: Date;
}

const PhotoSchema: Schema = new Schema({
  galleryId: { type: Schema.Types.ObjectId, ref: 'Gallery', required: true },
  thumbnailKey: { type: String, required: true },
  previewKey: { type: String, required: true },
  originalKey: { type: String, required: true },
  fileName: { type: String },
  sortOrder: { type: Number },
  createdAt: { type: Date, default: Date.now }
});

export const Photo = mongoose.model<IPhoto>('Photo', PhotoSchema);
