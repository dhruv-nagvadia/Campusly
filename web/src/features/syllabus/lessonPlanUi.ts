import type { BadgeTone } from '@/components/ui';
import type { NoClassReason, LessonPlanReviewState } from '@/api/dto/lessonPlans';
import type { LessonPlanWeekState } from '@/api/dto/syllabus';

const base = (schoolId: string) => `/schools/${schoolId}/syllabus`;

/** c11: `/schools/:schoolId/syllabus/lesson-plan?week=yyyy-mm-dd` */
export const lessonPlanPath = (schoolId: string, week?: string): string => `${base(schoolId)}/lesson-plan${week ? `?week=${week}` : ''}`;

/** c12: `/schools/:schoolId/syllabus/lesson-plans?week=&tab=&classId=&teacherId=&plan=` (empty values are left out). */
export function lessonPlanReviewPath(schoolId: string, q: { week?: string; tab?: LessonPlanReviewState; classId?: string; teacherId?: string; plan?: string } = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
  const s = p.toString();
  return `${base(schoolId)}/lesson-plans${s ? `?${s}` : ''}`;
}

export const WEEK_STATE_LABEL: Record<LessonPlanWeekState, string> = {
  waiting: 'Not due yet',
  draft: 'Draft',
  submitted: 'Submitted',
  approved: 'Approved',
  returned: 'Returned',
  not_submitted: 'Not submitted',
  on_leave: 'On leave',
  not_required: 'Not required',
  no_school: 'No school',
};

export const WEEK_STATE_TONE: Record<LessonPlanWeekState, BadgeTone> = {
  waiting: 'neutral',
  draft: 'neutral',
  submitted: 'info',
  approved: 'success',
  returned: 'warning',
  not_submitted: 'danger',
  on_leave: 'neutral',
  not_required: 'neutral',
  no_school: 'neutral',
};

export const NO_CLASS_REASON_LABEL: Record<NoClassReason, string> = { exam: 'Exam', revision_test: 'Revision test', activity_week: 'Activity week', other: 'Other' };

/** Tab order of c12. */
export const REVIEW_TABS: LessonPlanReviewState[] = ['submitted', 'approved', 'returned', 'not_submitted', 'on_leave', 'waiting'];
