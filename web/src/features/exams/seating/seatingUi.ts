/**
 * Flow 15a-3: paths and small shared helpers of the seating plan (a15), invigilation duties (a16), my exam duties (a17) and the print pages (a18).
 * Types and sentences are in `src/domain/examSeating.ts` and `src/api/dto/examSeating.ts`. The UI agents add helpers here instead of copying them
 * into pages.
 */
import { isApiError } from '@/api/dto/common';
import type { DutyConflictDto, DutyStatus, DutyUnfilledDetailsDto, DutyWarningsDetailsDto, PlanStatus, SeatingPrintKind, SeatingShortDetailsDto, SittingPlanState } from '@/api/dto/examSeating';
import type { BadgeTone } from '@/components/ui';

/** a15: `/schools/:schoolId/exams/seating?exam=<examId>&sitting=<key>&dialog=generate|rooms|move|replace|final`. Without `exam` the page opens the default exam of `GET /seating-choices`. */
export const seatingPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/seating${query ? `?${query}` : ''}`;
/** a16: `/schools/:schoolId/exams/duties?exam=<examId>&date=<yyyy-mm-dd>&dialog=generate|assign|add|publish&duty=<dutyId>&sitting=<key>&room=<roomId>`. */
export const dutiesPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/duties${query ? `?${query}` : ''}`;
/** a17: the caller's own duties. */
export const myDutiesPath = (schoolId: string): string => `/schools/${schoolId}/exams/duties/mine`;
/** a18: `/schools/:schoolId/exams/seating/print?exam=<examId>&kind=room_list|door_notice|roster&sitting=<key>&date=&room=<roomId>`. */
export const seatingPrintPath = (schoolId: string, query = ''): string => `/schools/${schoolId}/exams/seating/print${query ? `?${query}` : ''}`;

/** The menu paths that open the active school's pages (`ExamSeatingRedirect`, `ExamDutiesRedirect`, `MyExamDutiesRedirect`). */
export const SEATING_MENU_PATH = '/school/exam-seating';
export const DUTIES_MENU_PATH = '/school/exam-duties';
export const MY_DUTIES_MENU_PATH = '/school/my-exam-duties';

export const PLAN_STATE_TONE: Record<SittingPlanState, BadgeTone> = { none: 'neutral', draft: 'warning', final: 'success', stale: 'danger' };
export const PLAN_STATUS_TONE: Record<PlanStatus, BadgeTone> = { draft: 'warning', final: 'success' };
export const DUTY_STATUS_TONE: Record<DutyStatus, BadgeTone> = { assigned: 'success', unfilled: 'danger', replaced: 'neutral' };
export const CONFLICT_TONE: Record<DutyConflictDto['severity'], BadgeTone> = { warning: 'warning', error: 'danger' };
export const PRINT_KINDS: readonly SeatingPrintKind[] = ['room_list', 'door_notice', 'roster'];

/** A key that makes a write safe to send twice (the server answers `duplicate: true`). */
export const newKey = (): string => `req_${Math.random().toString(36).slice(2, 10)}`;

/* ---------- helpers added by the 15a-3 screens ---------- */

/** "1 room" / "3 rooms". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A 409 that the person may confirm: the page shows `text` and sends the same request again with `confirm: true`. */
export interface ConfirmAsk {
  code: 'CONFIRM_REQUIRED' | 'MIX_LIMIT';
  text: string;
}

export function confirmAsk(e: unknown): ConfirmAsk | null {
  if (!isApiError(e) || e.status !== 409) return null;
  if (e.data.code === 'CONFIRM_REQUIRED') {
    const text = typeof e.data.details?.text === 'string' ? e.data.details.text : e.data.message;
    return { code: 'CONFIRM_REQUIRED', text };
  }
  if (e.data.code === 'MIX_LIMIT') return { code: 'MIX_LIMIT', text: e.data.message };
  return null;
}

/** `details` of 409 `NOT_ENOUGH_SEATS`, or null for any other failure. */
export function shortageOf(e: unknown): SeatingShortDetailsDto | null {
  if (!isApiError(e) || e.data.code !== 'NOT_ENOUGH_SEATS' || !e.data.details) return null;
  return e.data.details as unknown as SeatingShortDetailsDto;
}

/** The warnings of 409 `DUTY_WARNINGS`, or null for any other failure. */
export function dutyWarningsOf(e: unknown): DutyConflictDto[] | null {
  if (!isApiError(e) || e.data.code !== 'DUTY_WARNINGS' || !e.data.details) return null;
  return (e.data.details as unknown as DutyWarningsDetailsDto).warnings ?? [];
}

/** The count of 409 `UNFILLED`, or null for any other failure. */
export function unfilledOf(e: unknown): number | null {
  if (!isApiError(e) || e.data.code !== 'UNFILLED' || !e.data.details) return null;
  return (e.data.details as unknown as DutyUnfilledDetailsDto).unfilled ?? 0;
}

/** The three tints that tell the classes of a room apart. The class label is always written as well, so colour is never the only sign. */
export const CLASS_TINTS = 3;
