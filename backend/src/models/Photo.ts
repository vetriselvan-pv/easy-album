import mongoose, { Schema, Document } from 'mongoose';

export interface IPhoto extends Document {
  shootId: mongoose.Types.ObjectId;
  originalKey: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadStatus: 'PENDING' | 'UPLOADED';
  sortOrder: number;
  createdAt: Date;
}

const PhotoSchema = new Schema<IPhoto>(
  {
    shootId: { type: Schema.Types.ObjectId, ref: 'Shoot', required: true, index: true },
    originalKey: { type: String, required: true, unique: true },
    fileName: { type: String, required: true },
    contentType: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
    uploadStatus: { type: String, enum: ['PENDING', 'UPLOADED'], default: 'PENDING', required: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

PhotoSchema.index({ shootId: 1, uploadStatus: 1, sortOrder: 1, createdAt: 1 });

export const Photo = mongoose.model<IPhoto>('Photo', PhotoSchema);
