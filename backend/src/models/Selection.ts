import mongoose, { Schema, Document } from 'mongoose';

export interface ISelection extends Document {
  shootId: mongoose.Types.ObjectId;
  photoIds: mongoose.Types.ObjectId[];
  fileNames: string[];
  submittedAt?: Date;
  updatedAt: Date;
}

const SelectionSchema = new Schema<ISelection>(
  {
    shootId: { type: Schema.Types.ObjectId, ref: 'Shoot', required: true, unique: true },
    photoIds: [{ type: Schema.Types.ObjectId, ref: 'Photo' }],
    fileNames: { type: [String], default: [] },
    submittedAt: { type: Date },
  },
  { timestamps: true },
);

export const Selection = mongoose.model<ISelection>('Selection', SelectionSchema);