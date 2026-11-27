import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetDiaryHomeQuery, useGetDiaryRulesQuery } from '@/api/endpoints/diary';
import { useAppSelector } from '@/app/hooks';
import { Button, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from './DiaryHome.module.css';

/** Roles that have a homework card on Home: a teacher (to review) and the leaders who watch the divisions (no homework). Every other role draws nothing. */
const CARD_ROLES: readonly RoleKey[] = ['teacher', 'coordinator', 'section_head'];

/**
 * Flow 14b-I: homework on Home. A teacher sees "Homework to review", a Coordinator or Section Head "Divisions with no homework"; each card is one link.
 * Loading is a skeleton, a failure one small retry line, and a card never blocks Home.
 */
export function DiaryHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const roleKey = workspace?.kind === 'school' ? workspace.roleKey : null;
  const schoolId =
    roleKey !== null && CARD_ROLES.includes(roleKey) ? (workspace?.school?.id ?? '') : '';
  const leader = roleKey === 'coordinator' || roleKey === 'section_head';
  const { data, isLoading, isError, refetch } = useGetDiaryHomeQuery(
    { schoolId },
    { skip: !schoolId },
  );
  const rules = useGetDiaryRulesQuery({ schoolId }, { skip: !schoolId || !leader });
  if (!schoolId || roleKey === null) return null;

  const title = leader ? 'Divisions with no homework' : 'Homework to review';
  if (isLoading) {
    return (
      <Card icon={BookOpen} tone="accent" title={title}>
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card icon={BookOpen} tone="accent" title={title}>
        <div className={styles.stack}>
          <p className={styles.muted}>Homework could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (leader) {
    const n = data.divisionsWithNoHomework;
    if (n === null) return null;
    const days = rules.data?.rules.noHomeworkDays ?? 3;
    return (
      <Card icon={BookOpen} tone="accent" title={title}>
        <Link className={styles.cardLink} to={`/schools/${schoolId}/diary`}>
          {n === 0
            ? 'Every division has posted homework.'
            : `${n} ${n === 1 ? 'division has' : 'divisions have'} posted no homework in ${days} days.`}
          <span className="sr-only"> Open the overview</span>
        </Link>
      </Card>
    );
  }

  const n = data.homeworkToReview;
  if (n === null) return null;
  return (
    <Card icon={BookOpen} tone="accent" title={title}>
      <Link className={styles.cardLink} to={`/schools/${schoolId}/diary/homework`}>
        {n === 0
          ? 'Nothing to review.'
          : `${n} ${n === 1 ? 'submission' : 'submissions'} waiting for your review.`}
        <span className="sr-only"> Open homework</span>
      </Link>
    </Card>
  );
}
