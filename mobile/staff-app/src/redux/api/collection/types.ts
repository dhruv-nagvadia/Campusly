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
  receiptNumber: string;
}
