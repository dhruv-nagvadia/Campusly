import { Award, BadgePercent, CalendarCheck, CalendarDays, ClipboardCheck, FileText, Megaphone, PenLine, ReceiptText, RotateCcw, UserPlus, type LucideIcon } from 'lucide-react';
import type { RequestDetailDto, RequestRowDto } from '@/api/dto/approvals';

/** A fee structure (or its revision) is decided twice: the Principal reviews it, then a Trustee approves it. */
export const isReviewStep = (r: Pick<RequestRowDto, 'action' | 'approverRole'>): boolean =>
  (r.action === 'fee_structure' || r.action === 'structure_revision') && r.approverRole === 'principal';

/** A teacher circular and a note to parents are decided with two buttons (Return, Approve); the writer draws them back on the record itself. */
export const isTwoButton = (action: string): boolean => action === 'circular' || action === 'student_note';

/** A marks change after the lock (Flow 15b-2, b10): Reject and Approve only; the reason of a rejection is 3 to 200 characters. */
export const isMarksChange = (action: string): boolean => action === 'marks_change';

/** Flow 15c-1: a publish request and a guardian result limit are decided with Reject (a note of 3 to 200 characters) and Approve; Ask info is not offered (`NOT_SUPPORTED`). */
export const isResultsAction = (action: string): boolean => action === 'result_publish' || action === 'guardian_result_limit';

/** Actions whose Reject note is 3 to 200 characters and that cannot be sent back with a question: a marks change and the two results actions. */
export const isShortNoteAction = (action: string): boolean => isMarksChange(action) || isResultsAction(action);

/** The toast after Approve, by what was approved (screen 3 exact copy). `scheduled`: a `result_publish` approved with a chosen time. */
export function approvedToast(r: Pick<RequestDetailDto, 'action' | 'step'>, scheduled = false): string {
  if (r.action === 'result_publish') return scheduled ? 'Approved. The result is scheduled. Families see nothing before then.' : 'Approved. The result is published. Every parent gets it within a minute.';
  if (r.action === 'guardian_result_limit') return 'Approved. The change to results access is in effect.';
  if (r.action === 'circular') return 'Approved. Circular sent to parents.';
  if (r.action === 'student_note') return 'Approved. Note sent to the parent.';
  if (r.action === 'marks_change') return 'Approved. The mark is changed and both values are logged.';
  if (r.action === 'concession') return "Approved. Concession applied to the student's dues.";
  if (r.action === 'concession_end') return 'Approved. Concession ended from the chosen instalment.';
  if (r.action === 'fee_structure' || r.action === 'structure_revision') {
    return r.step === 'review' ? 'Reviewed. Sent to the Trustee for approval.' : 'Approved. Structure approved and locked.';
  }
  if (r.action === 'concession_rule') return 'Approved. The rule applies from the next unpaid instalment.';
  if (r.action === 'opening_reversal') return 'Approved. The opening dues were reversed.';
  return 'Approved';
}

export type TypeKey = 'fees' | 'concessions' | 'other';

/** Which filter chip a request belongs to. */
export const typeOf = (action: string): TypeKey =>
  action === 'fee_structure' || action === 'structure_revision' ? 'fees' : action === 'concession' || action === 'concession_end' || action === 'concession_rule' ? 'concessions' : 'other';

/** Icon for a request: picked from its action key ("concession", "leave_shorten", "marks_change", ...). */
export function iconFor(kind: string | undefined): LucideIcon {
  const k = kind ?? '';
  if (k.includes('leave')) return CalendarDays;
  if (k.includes('concession') || k.includes('waiver')) return BadgePercent;
  if (k.includes('refund')) return RotateCcw;
  if (k.includes('marks') || k.includes('grace')) return ClipboardCheck;
  if (k.includes('result')) return Award;
  if (k.includes('attendance') || k.includes('regularisation')) return CalendarCheck;
  if (k.includes('circular') || k.includes('note')) return Megaphone;
  if (k.includes('correction')) return PenLine;
  if (k.includes('admission')) return UserPlus;
  if (k.includes('receipt')) return ReceiptText;
  return FileText;
}
