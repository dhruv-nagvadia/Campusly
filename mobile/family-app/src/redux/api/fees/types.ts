export type InstalmentStatus = 'paid' | 'due' | 'overdue' | 'upcoming';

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
}

export interface FeeReceipt {
  id: string;
  number: string;
  paidOn: string;
  amount: number;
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
