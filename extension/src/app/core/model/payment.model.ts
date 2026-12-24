import { PaymentCashMode } from '../services/payment.service';

export interface PaymentFormModel {
  amount: number | null;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes: string;
}
