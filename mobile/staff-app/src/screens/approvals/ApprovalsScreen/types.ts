import type { ApprovalStatus, ApprovalType, Requester } from '@/redux/api/approvals/types';
import type { ToneName } from '@/utils/types';

export type ApprovalsTab = 'waiting' | 'done';
export type ApprovalFilter = 'all' | ApprovalType;

export interface TypeStyle {
  label: string;
  filterLabel: string;
  tone: ToneName;
}

export interface ApprovalCardView {
  id: string;
  typeLabel: string;
  typeTone: ToneName;
  time: string;
  title: string;
  detail: string;
  requester: Requester;
  status: ApprovalStatus;
  /** Done tab: "Approved · Today" with its tone, and the remark if any. */
  outcome: { label: string; tone: ToneName } | null;
  remark: string | null;
}

export interface ReturnTarget {
  id: string;
  title: string;
}
