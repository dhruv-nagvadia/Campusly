import { NotebookPen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetSyllabusHomeQuery } from '@/api/endpoints/syllabusProgress';
import { useAppSelector } from '@/app/hooks';
import { Card } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { lessonPlanReviewPath } from '../lessonPlanUi';
import { plural } from '../syllabusUi';
import styles from '../lessonPlanReview.module.css';

/** Roles that review lesson plans. Every other role draws nothing here (a teacher's own card is in LessonPlanHomeCards). */
const REVIEWER_ROLES: readonly RoleKey[] = ['principal', 'vice_principal', 'section_head', 'coordinator'];

/**
 * Flow 14c-3, screen c15 addendum: the leaders' Home card "Lesson plans": how many plans wait for the person's decision (all weeks, own plan not
 * counted), opening the review page. Nothing is drawn while loading or when it fails (the syllabus card above already says so) and when the
 * school does not ask for lesson plans (`lessonPlans` is null).
 */
export function LessonPlanLeaderHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const roleKey = workspace?.kind === 'school' ? workspace.roleKey : null;
  const schoolId = roleKey !== null && REVIEWER_ROLES.includes(roleKey) ? (workspace?.school?.id ?? '') : '';
  const { data } = useGetSyllabusHomeQuery({ schoolId }, { skip: !schoolId });
  const toReview = data?.lessonPlans?.toReview ?? null;
  if (!schoolId || toReview === null) return null;

  return (
    <Card icon={NotebookPen} tone="info" title="Lesson plans">
      {toReview > 0 ? (
        <Link className={styles.homeLink} to={lessonPlanReviewPath(schoolId)}>
          {`${plural(toReview, 'plan')} to review`}
          <span className="sr-only"> Open the lesson plans</span>
        </Link>
      ) : (
        <p className={styles.muted}>Nothing is waiting for review.</p>
      )}
    </Card>
  );
}
