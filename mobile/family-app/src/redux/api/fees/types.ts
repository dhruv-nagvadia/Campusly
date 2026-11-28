export type InstalmentStatus = 'paid' | 'due' | 'overdue' | 'upcoming';
export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface FeeStudent {
  id: string;
  /** "Aarav · 5-A" */
  shortLabel: string;
}

export interface FeeInstalment {
  id: string;
  title: string;
  amount: number;
  status: InstalmentStatus;
  dueDate: string;
  paidOn: string | null;
  receiptId: string | null;
}

export interface FeeReceiptItem {
  title: string;
  amount: number;
}

export interface FeeReceipt {
  id: string;
  number: string;
  paidOn: string;
  amount: number;
  method: string;
  reference: string;
  payer: string;
  studentName: string;
  classLabel: string;
  items: FeeReceiptItem[];
}

export interface FeesSummary {
  student: FeeStudent;
  totalDue: number;
  /** Earliest due date of what is due now; null when nothing is due. */
  nextDueDate: string | null;
  paidThisYear: number;
  instalments: FeeInstalment[];
  receipts: FeeReceipt[];
}

export interface PayFeesBody {
  instalmentIds: string[];
  method: PaymentMethod;
}

export interface PayFeesResponse {
  receiptId: string;
}
