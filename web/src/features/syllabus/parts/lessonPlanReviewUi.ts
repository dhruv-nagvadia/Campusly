import { AlertTriangle, CheckCircle2, Clock, Hourglass, Plane, Undo2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { LessonPlanDecisionInputDto, LessonPlanDecisionResultDto, LessonPlanReviewState } from '@/api/dto/lessonPlans';
import { useDecideLessonPlanMutation } from '@/api/endpoints/lessonPlans';
import { useToast } from '@/components/ui';
import { id } from '@/lib/ids';

/** Return and Reopen remark: 10 to 500 characters (the detail answer carries the same limits; the list answer does not). */
export const REMARK_MIN = 10;
export const REMARK_MAX = 500;

export const STALE_TEXT = 'The teacher saved a newer version. Read it before you decide.';

export const STATE_ICON: Record<LessonPlanReviewState, LucideIcon> = {
  submitted: Clock,
  approved: CheckCircle2,
  returned: Undo2,
  not_submitted: AlertTriangle,
  on_leave: Plane,
  waiting: Hourglass,
};

/** Why a remark cannot be sent yet, or null. */
export function remarkProblem(value: string, min = REMARK_MIN, max = REMARK_MAX): string | null {
  const n = value.trim().length;
  if (n < min) return `Write at least ${min} characters so the teacher knows what to change.`;
  if (n > max) return `Keep the remark to ${max} characters or fewer.`;
  return null;
}

/** "19 Oct" from a week label: "Week of 19 Oct 2026" and "19 Oct to 25 Oct" both give "19 Oct". */
export const weekStart = (label: string): string => (label.replace(/^Week of /, '').split(' to ')[0] ?? label).replace(/ \d{4}$/, '');

export type DecisionOutcome = { ok: true; result: LessonPlanDecisionResultDto } | { ok: false; code: string; text: string; field: string | null; stale: boolean };

/** Which plan and which decision a call is running for; the clicked button shows loading and every other one is disabled. */
export interface BusyDecision {
  planId: string;
  decision: LessonPlanDecisionInputDto['decision'];
}

/** The decision call of c12, shared by the rows, the drawer and the dialogs. A new `clientRequestId` for each press. */
export function useLessonPlanDecision(schoolId: string) {
  const [decide] = useDecideLessonPlanMutation();
  const toast = useToast();
  const [busy, setBusy] = useState<BusyDecision | null>(null);

  const run = async (planId: string, body: Omit<LessonPlanDecisionInputDto, 'clientRequestId'>): Promise<DecisionOutcome> => {
    setBusy({ planId, decision: body.decision });
    try {
      const result = await decide({ schoolId, planId, body: { ...body, clientRequestId: id('lpd') } }).unwrap();
      toast(result.message);
      return { ok: true, result };
    } catch (e) {
      const code = errorCode(e) ?? 'ERROR';
      const field = isApiError(e) ? (e.data.fields?.remark ?? null) : null;
      if (code === 'PLAN_CHANGED') return { ok: false, code, text: STALE_TEXT, field, stale: true };
      if (code === 'ALREADY_DECIDED' && isApiError(e)) {
        const d = e.data.details ?? {};
        const status = typeof d.status === 'string' ? d.status : '';
        const by = typeof d.decidedBy === 'string' ? d.decidedBy : '';
        if (status && by) return { ok: false, code, text: `Already ${status} by ${by}.`, field, stale: true };
      }
      return { ok: false, code, text: field ?? errorMessage(e), field, stale: code === 'ALREADY_DECIDED' };
    } finally {
      setBusy(null);
    }
  };
  return { run, busy };
}

export type DecisionRunner = ReturnType<typeof useLessonPlanDecision>;
