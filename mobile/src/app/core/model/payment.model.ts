export const PAYMENT_CASH_MODES = [
  'UPI',
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'CHEQUE',
  'OTHER',
] as const;

export type PaymentCashMode = (typeof PAYMENT_CASH_MODES)[number];

export const CASH_MODE_LABELS: Record<PaymentCashMode, string> = {
  UPI: 'UPI',
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
  CHEQUE: 'Cheque',
  OTHER: 'Other',
};

export interface PaymentRecord {
  id: string;
  eventId: string;
  clientId: string;
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes?: string;
  createdAt?: string;
}

export interface PaymentSummary {
  feeAmount: number;
  totalPaid: number;
  pendingAmount: number;
  overpaidAmount: number;
  paymentCount: number;
  isFullyPaid: boolean;
}

export interface PaymentEventInfo {
  id: string;
  eventName: string;
  eventDate: string;
  eventLocation: string;
  eventContact: string;
  alternatePhone?: string;
  clientId: string;
  clientName?: string;
  clientPhone?: string;
  feeAmount: number;
}

export interface EventPaymentsResponse {
  event: PaymentEventInfo;
  summary: PaymentSummary;
  payments: PaymentRecord[];
}

export interface CreatePaymentPayload {
  eventId: string;
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes?: string;
}

export interface CreatePaymentResponse {
  payment: PaymentRecord;
  summary: PaymentSummary;
}

export interface DeletePaymentResponse {
  deleted: boolean;
  summary: PaymentSummary;
}

export interface PaymentFormModel {
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: string;
  notes: string;
}
