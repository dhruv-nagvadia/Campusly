export type ApprovalType = 'leave' | 'fee_concession' | 'marks_change' | 'other';
export type ApprovalStatus = 'waiting' | 'approved' | 'returned';

export interface Requester {
  name: string;
  initials: string;
  role: string;
}

export interface ApprovalRequest {
  id: string;
  type: ApprovalType;
  title: string;
  detail: string;
  requestedAt: string;
  requester: Requester;
  status: ApprovalStatus;
  decidedAt: string | null;
  remark: string | null;
}

export interface ApprovalsList {
  items: ApprovalRequest[];
}

export interface DecideApprovalBody {
  id: string;
  decision: 'approve' | 'return';
  /** Required when returning: 10 to 500 characters. */
  remark?: string;
}
