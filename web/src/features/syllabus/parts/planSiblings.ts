import type { PlanDto } from '@/api/dto/syllabus';
import { useGetMyPlansQuery, useGetSyllabusPlannerQuery } from '@/api/endpoints/syllabus';

export interface PlanSibling {
  id: string;
  label: string;
  /** Locked divisions cannot be spread by a teacher. */
  locked: boolean;
}

/**
 * The other divisions of this class and subject that "Spread evenly" may also fill in. The office roles read them from the planner,
 * a teacher from their own list (the planner has no "mine" flag). The server still decides: a division it refuses answers with its own message.
 */
export function usePlanSiblings(schoolId: string, plan: PlanDto, enabled: boolean): { items: PlanSibling[]; loading: boolean } {
  const office = plan.can.lock;
  const planner = useGetSyllabusPlannerQuery({ schoolId, classId: plan.classId }, { skip: !enabled || !office });
  const mine = useGetMyPlansQuery({ schoolId }, { skip: !enabled || office });

  if (office) {
    const subject = planner.data?.classes.find((c) => c.classId === plan.classId)?.subjects.find((s) => s.subjectId === plan.subjectId && s.divisions.some((d) => d.divisionId === plan.divisionId));
    const items = (subject?.divisions ?? []).filter((d) => d.divisionId !== plan.divisionId && d.planState !== 'not_published').map((d) => ({ id: d.divisionId, label: d.label, locked: false }));
    return { items, loading: planner.isLoading };
  }
  const items = (mine.data?.items ?? [])
    .filter((r) => r.subjectId === plan.subjectId && r.classLabel === plan.classLabel && r.divisionId !== plan.divisionId && r.syllabusState === 'published')
    .map((r) => ({ id: r.divisionId, label: r.divisionLabel, locked: r.locked }));
  return { items, loading: mine.isLoading };
}
