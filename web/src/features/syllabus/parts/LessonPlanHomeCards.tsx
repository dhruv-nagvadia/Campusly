import { Link } from 'react-router-dom';
import { useGetSyllabusHomeQuery } from '@/api/endpoints/syllabusProgress';
import { useAppSelector } from '@/app/hooks';
import { Card } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { lessonPlanPath } from '../lessonPlanUi';
import { LessonPlanLateBadge, LessonPlanWeekChip } from './LessonPlanWeekChip';
import styles from '../lessonPlan.module.css';

/** Roles that can have their own plan to send. The query is the same one as the syllabus cards use, so Home reads it once. */
const MINE_ROLES: readonly RoleKey[] = ['teacher', 'principal', 'vice_principal', 'section_head', 'coordinator'];

/**
 * Flow 14c-3, screen c15: "Lesson plan" on Home, the caller's own plan for the week at a glance (state, due time) with a link to c11. It draws
 * nothing while loading, on a failure (the syllabus card of Home already shows the retry) or when the person sends no plan (`mine` is null).
 */
export function LessonPlanHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const roleKey = workspace?.kind === 'school' ? workspace.roleKey : null;
  const schoolId = roleKey !== null && MINE_ROLES.includes(roleKey) ? (workspace?.school?.id ?? '') : '';
  const { data } = useGetSyllabusHomeQuery({ schoolId }, { skip: !schoolId });
  const mine = data?.lessonPlans?.mine;
  if (!schoolId || !mine) return null;

  return (
    <Card title="Lesson plan">
      <div className={styles.homeStack}>
        <div className={styles.linkLine}>
          <Link className={styles.cardLink} to={lessonPlanPath(schoolId, mine.week)}>
            {mine.weekLabel}
            <span className="sr-only"> Open my lesson plan</span>
          </Link>
          <LessonPlanWeekChip state={mine.state} />
          {mine.late && <LessonPlanLateBadge />}
        </div>
        <p className={styles.small}>{mine.dueText}</p>
      </div>
    </Card>
  );
}
