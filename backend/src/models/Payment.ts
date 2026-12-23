import mongoose, { Document, Schema } from 'mongoose';

export const paymentCashModes = [
  'CASH',
  'UPI',
  'CARD',
  'BANK_TRANSFER',
  'CHEQUE',
  'OTHER',
] as const;

export type PaymentCashMode = (typeof paymentCashModes)[number];

export interface IPayment extends Document {
  photographerId: mongoose.Types.ObjectId;
  eventId: mongoose.Types.ObjectId;
  clientId: mongoose.Types.ObjectId;
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    photographerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: 'Client', required: true, index: true },
    amount: { type: Number, required: true, min: 0.01 },
    cashMode: { type: String, enum: paymentCashModes, required: true },
    paymentDate: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true },
);

PaymentSchema.index({ eventId: 1, paymentDate: -1, createdAt: -1 });
PaymentSchema.index({ photographerId: 1, paymentDate: -1 });

export const Payment = mongoose.model<IPayment>('Payment', PaymentSchema);
