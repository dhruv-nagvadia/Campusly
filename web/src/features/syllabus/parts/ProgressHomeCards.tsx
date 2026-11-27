import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetSyllabusHomeQuery } from '@/api/endpoints/syllabusProgress';
import { useAppSelector } from '@/app/hooks';
import { Button, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { ProgressStatusChip } from './ProgressStatusChip';
import { minePath, plural, progressPath } from './progressUi';
import { plannerPath } from '../syllabusUi';
import styles from './progress.module.css';

/** Roles that have a syllabus card on Home: a teacher (own subjects) and the leaders who watch progress. Every other role draws nothing. */
const CARD_ROLES: readonly RoleKey[] = ['teacher', 'principal', 'vice_principal', 'section_head', 'coordinator'];

/**
 * Flow 14c-2, screen c15: syllabus on Home. A teacher sees "Syllabus now" (the chapter being taught in each own division-subject); a leader sees
 * "Syllabus progress" (covered, planned, behind). Loading is a skeleton, a failure one small retry line, and a card never blocks Home.
 */
export function ProgressHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const roleKey = workspace?.kind === 'school' ? workspace.roleKey : null;
  const schoolId = roleKey !== null && CARD_ROLES.includes(roleKey) ? (workspace?.school?.id ?? '') : '';
  const { data, isLoading, isError, refetch } = useGetSyllabusHomeQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId || roleKey === null) return null;

  const teacher = roleKey === 'teacher';
  const title = teacher ? 'Syllabus now' : 'Syllabus progress';
  if (isLoading) {
    return (
      <Card icon={BookOpen} tone="info" title={title}>
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card icon={BookOpen} tone="info" title={title}>
        <div className={styles.stack}>
          <p className={styles.muted}>Syllabus progress could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  if (data.kind === 'teacher') {
    return (
      <Card icon={BookOpen} tone="info" title={title}>
        {data.now.length === 0 ? (
          <p className={styles.muted}>No published syllabus for your subjects yet.</p>
        ) : (
          <ul className={styles.homeList} aria-label="Chapters being taught">
            {data.now.map((n) => (
              <li key={`${n.divisionId}-${n.subjectId}`} className={styles.homeRow}>
                <Link className={styles.cardLink} to={minePath(schoolId)}>
                  {n.divisionLabel} {n.subjectName}: {n.stage === 'revision' || !n.chapterName ? 'Revision' : n.chapterName}
                  <span className="sr-only"> Open my syllabus</span>
                </Link>
                <ProgressStatusChip status={n.status} label={n.statusLabel} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (data.kind === 'leader' && data.leader) {
    const l = data.leader;
    return (
      <Card icon={BookOpen} tone="info" title={title}>
        <div className={styles.stack}>
          <Link className={styles.cardLink} to={progressPath(schoolId)}>
            Covered {l.coveredPercent}%, planned by now {l.plannedPercent}%.{' '}
            {l.behind === 0 ? 'No class-subject is behind by 2 or more chapters.' : `${plural(l.behind, 'class-subject is', 'class-subjects are')} behind by 2 or more chapters.`}
            <span className="sr-only"> Open progress by class and subject</span>
          </Link>
          {l.plansMissing > 0 && <p className={styles.muted}>{plural(l.plansMissing, 'class-subject has', 'class-subjects have')} no planned dates.</p>}
          {l.unpublished !== null && l.unpublished > 0 && (
            <Link className={styles.cardLink} to={plannerPath(schoolId)}>
              Syllabus not published for {plural(l.unpublished, 'class-subject')}.
              <span className="sr-only"> Open the syllabus planner</span>
            </Link>
          )}
        </div>
      </Card>
    );
  }
  return null;
}
