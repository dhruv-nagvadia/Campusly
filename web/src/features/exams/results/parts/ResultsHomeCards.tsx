import { AlertTriangle, Award, RotateCw } from 'lucide-react';
import { isApiError } from '@/api/dto/common';
import type { ResultsHomeCellDto, ResultsHomeClassTeacherDto, ResultsHomePrincipalDto, ResultsHomeSubjectTeacherDto } from '@/api/dto/results';
import { useGetParentResultsQuery, useGetResultsHomeQuery } from '@/api/endpoints/results';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { parentResultPath, parentResultsPath, resultsApprovalsQuery, resultsBoardPath, resultsRechecksPath, resultsRemarksPath, resultsTrackerPath } from '../resultsUi';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

export interface ResultsHomeCardsProps {
  schoolId: string;
}

/** The staff roles that can get a results card (c12). Everyone else (Trustee, Administrative Officer, students, other staff) draws nothing and asks nothing. */
const CARD_ROLES: readonly RoleKey[] = ['teacher', 'coordinator', 'section_head', 'vice_principal', 'principal'];

const classes = (n: number): string => `${n} ${n === 1 ? 'class' : 'classes'}`;

function PrincipalCard({ schoolId, p }: { schoolId: string; p: ResultsHomePrincipalDto }) {
  if (p.awaiting === 0 && p.scheduled === 0 && p.held === 0 && p.overdueRechecks === 0) return null;
  return (
    <Card icon={Award} tone="warning" title="Results waiting" aria-label="Results waiting">
      <ul className={styles.homeLines}>
        {p.awaiting > 0 && (
          <li>
            <p>{`${p.awaiting} ${p.awaiting === 1 ? 'publish request waits' : 'publish requests wait'} for you.`}</p>
          </li>
        )}
        {p.scheduled > 0 && (
          <li>
            <p>{`${classes(p.scheduled)} scheduled to publish.`}</p>
          </li>
        )}
        {p.held > 0 && (
          <li>
            <p className={page.danger}>
              <span className={page.iconWord}>
                <AlertTriangle size={14} aria-hidden="true" />
                {`${p.held} on hold: a marks change is waiting.`}
              </span>
            </p>
          </li>
        )}
        {p.overdueRechecks > 0 && (
          <li>
            <p className={page.danger}>{`${p.overdueRechecks} re-check ${p.overdueRechecks === 1 ? 'request is' : 'requests are'} overdue.`}</p>
          </li>
        )}
      </ul>
      <div className={page.buttons}>
        {p.awaiting > 0 && (
          <ButtonLink to={`/school/approvals?${resultsApprovalsQuery}`} variant="secondary">
            Open publish requests
          </ButtonLink>
        )}
        {p.overdueRechecks > 0 && (
          <ButtonLink to={resultsRechecksPath(schoolId)} variant="secondary">
            Open re-checks
          </ButtonLink>
        )}
        <ButtonLink to={resultsBoardPath(schoolId)} variant="secondary">
          Results to parents
        </ButtonLink>
      </div>
    </Card>
  );
}

function CellCard({ schoolId, c }: { schoolId: string; c: ResultsHomeCellDto }) {
  if (c.toPublish === 0 && c.awaiting === 0 && c.scheduled === 0 && c.overdueRechecks === 0) return null;
  return (
    <Card icon={Award} tone="accent" title="Results to publish" aria-label="Results to publish">
      <ul className={styles.homeLines}>
        <li>
          <p>{c.toPublish > 0 ? `${classes(c.toPublish)} ready for ${c.examName}.` : `Nothing is ready to publish for ${c.examName}.`}</p>
        </li>
        {c.awaiting > 0 && (
          <li>
            <p className={page.small}>{`${c.awaiting} waiting for the Principal.`}</p>
          </li>
        )}
        {c.scheduled > 0 && (
          <li>
            <p className={page.small}>{`${c.scheduled} scheduled.`}</p>
          </li>
        )}
        {c.seenPercent !== null && (
          <li>
            <p className={page.small}>{`Seen by parents: ${c.seenPercent}%.`}</p>
          </li>
        )}
        {c.overdueRechecks > 0 && (
          <li>
            <p className={page.danger}>{`${c.overdueRechecks} re-check ${c.overdueRechecks === 1 ? 'request is' : 'requests are'} overdue.`}</p>
          </li>
        )}
      </ul>
      <div className={page.buttons}>
        <ButtonLink to={resultsBoardPath(schoolId, `exam=${c.examId}`)} variant="secondary" aria-label={`Open results of ${c.examName}`}>
          Results to parents
        </ButtonLink>
        {c.overdueRechecks > 0 && (
          <ButtonLink to={resultsRechecksPath(schoolId, `exam=${c.examId}&status=overdue`)} variant="secondary">
            Open re-checks
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}

function ClassTeacherCard({ schoolId, items }: { schoolId: string; items: ResultsHomeClassTeacherDto[] }) {
  const open = items.filter((i) => i.notAcknowledged > 0);
  if (open.length === 0) return null;
  return (
    <Card icon={Award} tone="info" title="Not yet acknowledged" aria-label="Not yet acknowledged">
      <ul className={styles.homeLines}>
        {open.map((i) => (
          <li key={`${i.examId}-${i.divisionId}`}>
            <p>{`${i.notAcknowledged} ${i.notAcknowledged === 1 ? 'student' : 'students'} in ${i.divisionLabel} for ${i.examName}.`}</p>
          </li>
        ))}
      </ul>
      <div className={page.buttons}>
        {open.map((i) => (
          <ButtonLink key={`${i.examId}-${i.divisionId}`} to={resultsTrackerPath(schoolId, i.divisionId, `exam=${i.examId}&filter=not_acknowledged`)} variant="secondary" aria-label={`Open the tracker of ${i.divisionLabel}`}>
            {open.length > 1 ? `Tracker, ${i.divisionLabel}` : 'Open the tracker'}
          </ButtonLink>
        ))}
      </div>
    </Card>
  );
}

function SubjectTeacherCard({ schoolId, t }: { schoolId: string; t: ResultsHomeSubjectTeacherDto }) {
  if (t.rechecksOpen === 0 && t.remarksToWrite === 0) return null;
  return (
    <Card icon={Award} tone="warning" title="Re-checks open" aria-label="Re-checks open">
      <ul className={styles.homeLines}>
        {t.rechecksOpen > 0 && (
          <li>
            <p>{`${t.rechecksOpen} re-check ${t.rechecksOpen === 1 ? 'request is' : 'requests are'} open for you.`}</p>
          </li>
        )}
        {t.overdue > 0 && (
          <li>
            <p className={page.danger}>{`${t.overdue} overdue.`}</p>
          </li>
        )}
        {t.remarksToWrite > 0 && (
          <li>
            <p className={page.small}>{`${t.remarksToWrite} ${t.remarksToWrite === 1 ? 'subject has' : 'subjects have'} no remarks written yet.`}</p>
          </li>
        )}
      </ul>
      <div className={page.buttons}>
        {t.rechecksOpen > 0 && (
          <ButtonLink to={resultsRechecksPath(schoolId)} variant={t.overdue > 0 ? 'primary' : 'secondary'}>
            Open re-checks
          </ButtonLink>
        )}
        {t.remarksToWrite > 0 && (
          <ButtonLink to={resultsRemarksPath(schoolId)} variant="secondary">
            Write remarks
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}

function StaffCards({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error, refetch } = useGetResultsHomeQuery({ schoolId });
  if (isLoading) {
    return (
      <Card icon={Award} tone="accent" title="Results" aria-busy="true">
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isApiError(error) && (error.status === 403 || error.status === 404)) return null;
  if (error) {
    return (
      <Card icon={Award} tone="accent" title="Results">
        <Alert
          tone="danger"
          action={
            <Button variant="secondary" size="sm" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          Results could not be loaded.
        </Alert>
      </Card>
    );
  }
  if (!data) return null;
  return (
    <>
      {data.principal && <PrincipalCard schoolId={schoolId} p={data.principal} />}
      {data.cell && <CellCard schoolId={schoolId} c={data.cell} />}
      {data.classTeachers.length > 0 && <ClassTeacherCard schoolId={schoolId} items={data.classTeachers} />}
      {data.subjectTeacher && <SubjectTeacherCard schoolId={schoolId} t={data.subjectTeacher} />}
    </>
  );
}

/** The parent's "New result" card: one line per child with a result nobody of the family has acknowledged yet. */
function ParentCard() {
  const { data, isLoading, error } = useGetParentResultsQuery();
  if (isLoading || error || !data) return null;
  const withNew = data.children.filter((c) => c.newCount > 0);
  if (withNew.length === 0) return null;
  const shownNew = data.items.filter((i) => i.isNew);
  const single = withNew.length === 1 && withNew[0]?.studentId === data.childId && shownNew.length === 1 ? shownNew[0] : undefined;
  const child = withNew[0];
  return (
    <Card icon={Award} tone="success" title="New result" aria-label="New result">
      <ul className={styles.homeLines}>
        {withNew.map((c) => (
          <li key={c.studentId}>
            <p>{single && c.studentId === data.childId ? `${c.name}'s ${single.examName} result is ready.` : `${c.name} has ${c.newCount} new ${c.newCount === 1 ? 'result' : 'results'}.`}</p>
          </li>
        ))}
      </ul>
      <ButtonLink to={single && child ? parentResultPath(single.publicationId, child.studentId) : parentResultsPath(withNew.length === 1 ? child?.studentId : undefined)} variant="secondary">
        See the result
      </ButtonLink>
    </Card>
  );
}

/**
 * Screen c12: the results cards on Home. A Principal sees "Results waiting", the exam cell "Results to publish", a class teacher "Not yet acknowledged", a subject
 * teacher "Re-checks open", a parent "New result". A role without a card gets nothing; an empty count draws no card. Never a mark or a grade.
 */
export function ResultsHomeCards({ schoolId }: ResultsHomeCardsProps) {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind === 'parent') return <ParentCard />;
  if (schoolId === '' || workspace?.kind !== 'school' || !CARD_ROLES.includes(workspace.roleKey)) return null;
  return <StaffCards schoolId={schoolId} />;
}
