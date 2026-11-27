import { AlertTriangle, ClipboardCheck, RotateCw } from 'lucide-react';
import { isApiError } from '@/api/dto/common';
import type { MarksHomeCellDto, MarksHomePrincipalDto, MarksHomeTeacherDto } from '@/api/dto/marks';
import { useGetMarksHomeQuery } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { marksApprovalsQuery, marksModerationPath, marksProgressPath, myMarksPath } from '../../marksUi';
import { shortDate } from '../marksGridUi';
import page from '../marks.module.css';
import styles from '../marksBoard.module.css';

export interface MarksHomeCardsProps {
  schoolId: string;
}

/** The roles that get a marks card (b14). Everyone else (Trustee, Administrative Officer, parents, students, other staff) draws nothing and asks nothing. */
const CARD_ROLES: readonly RoleKey[] = ['teacher', 'coordinator', 'section_head', 'vice_principal', 'principal'];

const sheets = (n: number): string => `${n} ${n === 1 ? 'sheet' : 'sheets'}`;

function TeacherCard({ schoolId, t }: { schoolId: string; t: MarksHomeTeacherDto }) {
  const done = t.sheetsToEnter === 0;
  return (
    <Card icon={ClipboardCheck} tone="accent" title="Marks to enter" aria-label="Marks to enter">
      <ul className={styles.homeLines}>
        {done ? (
          <li>
            <p className={page.ok}>{`All your marks for ${t.examName} are submitted.`}</p>
          </li>
        ) : (
          <>
            <li>
              <p>{`${sheets(t.sheetsToEnter)} to enter for ${t.examName}.`}</p>
            </li>
            {t.deadline && (
              <li>
                {t.overdue ? (
                  <p className={page.danger}>
                    <span className={page.iconWord}>
                      <AlertTriangle size={14} aria-hidden="true" />
                      {`Deadline passed on ${shortDate(t.deadline)}.`}
                      <span className="sr-only"> Your sheets are past the deadline.</span>
                    </span>
                  </p>
                ) : (
                  <p className={page.small}>{`Deadline ${shortDate(t.deadline)}.`}</p>
                )}
              </li>
            )}
          </>
        )}
      </ul>
      <ButtonLink to={myMarksPath(schoolId, `exam=${t.examId}`)} variant={done ? 'secondary' : 'primary'} aria-label={`${done ? 'View sheets' : 'Enter marks'} for ${t.examName}`}>
        {done ? 'View sheets' : 'Enter marks'}
      </ButtonLink>
    </Card>
  );
}

function CellCard({ schoolId, c }: { schoolId: string; c: MarksHomeCellDto }) {
  const extra = [c.overdue > 0 ? `${c.overdue} ${c.overdue === 1 ? 'is' : 'are'} past the deadline.` : '', c.noTeacher > 0 ? `${c.noTeacher} ${c.noTeacher === 1 ? 'has' : 'have'} no teacher allocated.` : ''].filter(Boolean);
  return (
    <Card icon={ClipboardCheck} tone="warning" title="Pending sheets" aria-label="Pending sheets">
      <ul className={styles.homeLines}>
        <li>
          <p className={c.pending === 0 ? page.ok : undefined}>{c.pending === 0 ? `All ${c.sheets} sheets are submitted.` : `${c.pending} of ${c.sheets} sheets are not submitted.`}</p>
        </li>
        {c.pending > 0 && extra.length > 0 && (
          <li>
            <p className={c.overdue > 0 ? page.danger : page.small}>
              {c.overdue > 0 && <AlertTriangle size={14} aria-hidden="true" />} {extra.join(' ')}
            </p>
          </li>
        )}
        <li>
          <p className={page.small}>{c.examName}</p>
        </li>
      </ul>
      <ButtonLink to={marksProgressPath(schoolId, `exam=${c.examId}`)} variant="secondary" aria-label={`See progress of ${c.examName}`}>
        See progress
      </ButtonLink>
    </Card>
  );
}

function PrincipalCard({ schoolId, p }: { schoolId: string; p: MarksHomePrincipalDto }) {
  if (p.changesWaiting === 0 && p.moderationWaiting === 0) return null;
  return (
    <Card icon={ClipboardCheck} tone="warning" title="Marks changes waiting" aria-label="Marks changes waiting">
      <ul className={styles.homeLines}>
        {p.changesWaiting > 0 && (
          <li>
            <p>{`${p.changesWaiting} marks ${p.changesWaiting === 1 ? 'change waits' : 'changes wait'} for you.`}</p>
          </li>
        )}
        {p.moderationWaiting > 0 && (
          <li>
            <p>{`${p.moderationWaiting} ${p.moderationWaiting === 1 ? 'paper needs' : 'papers need'} grace.`}</p>
          </li>
        )}
      </ul>
      <div className={page.buttons}>
        {p.changesWaiting > 0 && (
          <ButtonLink to={`/school/approvals?${marksApprovalsQuery}`} variant="secondary">
            Open marks changes
          </ButtonLink>
        )}
        {p.moderationWaiting > 0 && (
          <ButtonLink to={marksModerationPath(schoolId)} variant="secondary">
            Give grace
          </ButtonLink>
        )}
        <ButtonLink to={marksProgressPath(schoolId)} variant="secondary">
          See progress
        </ButtonLink>
      </div>
    </Card>
  );
}

/**
 * Screen b14: the marks cards on Home. A Teacher sees "Marks to enter", a Coordinator, Section Head, Vice Principal or Principal "Pending sheets", the
 * Principal also "Marks changes waiting" (15b-2). A card shows only while an exam is open for marks entry and never shows a mark or a student name.
 */
export function MarksHomeCards({ schoolId }: MarksHomeCardsProps) {
  const workspace = useAppSelector(selectActiveWorkspace);
  const allowed = schoolId !== '' && workspace?.kind === 'school' && CARD_ROLES.includes(workspace.roleKey);
  const { data, isLoading, error, refetch } = useGetMarksHomeQuery({ schoolId }, { skip: !allowed });
  if (!allowed) return null;
  if (isLoading) {
    return (
      <Card icon={ClipboardCheck} tone="accent" title="Marks entry" aria-busy="true">
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isApiError(error) && (error.status === 403 || error.status === 404)) return null;
  if (error) {
    return (
      <Card icon={ClipboardCheck} tone="accent" title="Marks entry">
        <Alert
          tone="danger"
          action={
            <Button variant="secondary" size="sm" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          Marks could not be loaded.
        </Alert>
      </Card>
    );
  }
  if (!data) return null;
  return (
    <>
      {data.teacher && <TeacherCard schoolId={schoolId} t={data.teacher} />}
      {data.cell && <CellCard schoolId={schoolId} c={data.cell} />}
      {data.principal && <PrincipalCard schoolId={schoolId} p={data.principal} />}
    </>
  );
}
