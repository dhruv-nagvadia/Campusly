import { Badge, type BadgeTone } from '@/components/ui';
import type { DivisionState } from '@/api/dto/attendance';
import { ATT_STATE_LABELS, STATUS_LABELS, type AttState, type DayStatus } from '@/domain/attendance';

/** Shared bits of the Flow 13b attendance screens: status chips (a letter and a word, never colour alone) and state chips. */

const STATUS_TONE: Record<DayStatus, BadgeTone> = { P: 'success', A: 'danger', L: 'warning', H: 'warning', LV: 'info' };
export const statusTone = (s: DayStatus): BadgeTone => STATUS_TONE[s];

/** "A Absent", "P Present". */
export function StatusBadge({ status }: { status: DayStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]}>
      <span aria-hidden="true">{status}</span> {STATUS_LABELS[status]}
    </Badge>
  );
}

const STATE_TONE: Record<DivisionState, BadgeTone> = { marked: 'success', marked_late: 'warning', not_marked: 'danger', no_one: 'danger', no_school: 'neutral' };
export const divisionTone = (s: DivisionState): BadgeTone => STATE_TONE[s];

/** The chip of a division on a day: "Marked 07:52", "Marked late 11:05", "Not marked", "No one to mark". */
export function divisionStateText(state: DivisionState, markedAt: string | null): string {
  switch (state) {
    case 'marked':
      return markedAt ? `Marked ${markedAt}` : 'Marked';
    case 'marked_late':
      return markedAt ? `Marked late ${markedAt}` : 'Marked late';
    case 'no_one':
      return 'No one to mark';
    case 'no_school':
      return 'No school';
    default:
      return 'Not marked';
  }
}

export function DivisionStateBadge({ state, markedAt }: { state: DivisionState; markedAt: string | null }) {
  return <Badge tone={STATE_TONE[state]}>{divisionStateText(state, markedAt)}</Badge>;
}

const ATT_TONE: Record<AttState, BadgeTone> = { ok: 'success', watch: 'warning', below: 'danger' };
export function AttStateBadge({ state }: { state: AttState }) {
  return <Badge tone={ATT_TONE[state]}>{ATT_STATE_LABELS[state]}</Badge>;
}

/** Link to a register of a school day. */
export const registerPath = (schoolId: string, divisionId: string, date?: string): string => `/schools/${schoolId}/attendance/mark/${divisionId}${date ? `?date=${date}` : ''}`;
