export type DueStatus = 'due' | 'overdue' | 'upcoming';
export type PaymentMode = 'cash' | 'upi' | 'cheque' | 'card';

export interface CollectStudent {
  id: string;
  name: string;
  initials: string;
  classLabel: string;
  roll: number;
  admissionNo: string;
  parentName: string;
  parentMobile: string;
}

export interface StudentDue {
  id: string;
  title: string;
  dueDate: string;
  amount: number;
  status: DueStatus;
}

export interface StudentDues {
  student: CollectStudent;
  dues: StudentDue[];
  cashInHand: number;
  /** The receipt number the next payment will get. */
  nextReceiptNumber: string;
}

export interface CollectPaymentBody {
  studentId: string;
  dueIds: string[];
  mode: PaymentMode;
  amount: number;
  reference?: string;
}

export interface CollectPaymentResponse {
  receiptId: string;
  receiptNumber: string;
}

export interface ReceiptSummary {
  id: string;
  number: string;
  studentName: string;
  classLabel: string;
  amount: number;
  mode: PaymentMode;
  at: string;
}

export interface ReceiptItem {
  title: string;
  amount: number;
}

export interface ReceiptDetail extends ReceiptSummary {
  items: ReceiptItem[];
  reference: string | null;
  parentName: string;
  collectedBy: string;
}

export interface ModeTotal {
  mode: PaymentMode;
  label: string;
  amount: number;
  count: number;
}

export interface DayTotal {
  day: string;
  amount: number;
}

export interface CollectionSummary {
  /** "Whole school" for the Principal, "Your counter" for a cashier. */
  scopeLabel: string;
  dateLabel: string;
  total: number;
  receipts: number;
  byMode: ModeTotal[];
  week: DayTotal[];
  cashInHand: number;
  handedOverAt: string | null;
  canHandOver: boolean;
  recent: ReceiptSummary[];
}
