import mongoose, { Document, Schema } from 'mongoose';

export interface IOtpCode extends Document {
  phoneNumber: string;
  purpose: 'LOGIN';
  codeHash: string;
  attempts: number;
  resendAfter: Date;
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
}

const OtpCodeSchema = new Schema<IOtpCode>(
  {
    phoneNumber: { type: String, required: true, index: true },
    purpose: { type: String, enum: ['LOGIN'], default: 'LOGIN', required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0, required: true },
    resendAfter: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    consumedAt: { type: Date },
  },
  { timestamps: true },
);

// Automatically remove expired OTP documents from MongoDB.
OtpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OtpCodeSchema.index({ phoneNumber: 1, purpose: 1, createdAt: -1 });

export const OtpCode = mongoose.model<IOtpCode>('OtpCode', OtpCodeSchema);
