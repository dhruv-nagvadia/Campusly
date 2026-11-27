import { CalendarDays } from 'lucide-react';
import { isApiError } from '@/api/dto/common';
import type { ExamHomeDto } from '@/api/dto/examSheet';
import { useGetExamHomeQuery, useGetParentExamsQuery } from '@/api/endpoints/examSheet';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { examsPath } from '../../examsUi';
import { ExamDutyCard } from '../../seating/parts/ExamDutyCard';
import { dateSheetPath, hallTicketsPath, PARENT_EXAMS_PATH, rangeText } from '../sheetUi';
import styles from '../sheet.module.css';

/** The roles that get the exam duties card (15a-3). The server answers 403 for the others and the card is left out. */
const DUTY_CARD_ROLES: readonly RoleKey[] = ['principal', 'vice_principal', 'coordinator', 'section_head', 'administrative_officer', 'teacher', 'staff', 'department_staff'];

/** The roles that get the date sheet card (a14). Everyone else draws nothing and asks nothing. */
const CARD_ROLES: readonly RoleKey[] = ['principal', 'vice_principal', 'coordinator', 'section_head', 'teacher', 'administrative_officer'];

function StaffCard({ schoolId, home }: { schoolId: string; home: ExamHomeDto }) {
  const exam = home.exam;
  return (
    <Card icon={CalendarDays} tone="accent" title="Exams and date sheets" aria-label="Exams and date sheets">
      {home.lines.length === 0 ? (
        <p className={styles.small}>No exam with dates is coming up.</p>
      ) : (
        <div className={styles.homeLines}>
          {home.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      )}
      {home.kind === 'cell' && exam && (
        <div className={styles.tags}>
          <Badge tone={home.classesSent > 0 ? 'success' : 'neutral'}>{`${home.classesSent} sent`}</Badge>
          {home.classesDraft > 0 && <Badge tone="warning">{`${home.classesDraft} in draft`}</Badge>}
          {home.classesNone > 0 && <Badge tone="neutral">{`${home.classesNone} not started`}</Badge>}
          {home.notSentSoon > 0 && <Badge tone="danger">{`${home.notSentSoon} not sent, exam is near`}</Badge>}
          {home.ticketsMissing > 0 && <Badge tone="warning">{`${home.ticketsMissing} hall tickets with a missing detail`}</Badge>}
        </div>
      )}
      <div className={styles.saveButtons}>
        {exam ? (
          <>
            <ButtonLink to={dateSheetPath(schoolId, exam.id)} variant="primary" aria-label={`Open the date sheet of ${exam.name}`}>
              Date sheet
            </ButtonLink>
            {home.kind === 'cell' && (
              <ButtonLink to={hallTicketsPath(schoolId, exam.id)} variant="secondary" aria-label={`Open the hall tickets of ${exam.name}`}>
                Hall tickets
              </ButtonLink>
            )}
          </>
        ) : (
          <ButtonLink to={examsPath(schoolId)} variant="secondary">
            Open exams
          </ButtonLink>
        )}
      </div>
    </Card>
  );
}

function StaffHome({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error } = useGetExamHomeQuery({ schoolId });
  // A role the server does not serve (403) or a school with no exams module data (404): the card is left out, not shown as an error.
  if (isApiError(error) && (error.status === 403 || error.status === 404)) return null;
  if (isLoading) return <Skeleton lines={2} />;
  if (!data) return null;
  return <StaffCard schoolId={schoolId} home={data} />;
}

/** The Parent's "Next exam" card. It reads with `peek` so the Home page does not count as the family opening the Exams tab. */
function ParentCard() {
  const { data } = useGetParentExamsQuery({ peek: true });
  if (!data || data.state !== 'ok' || !data.exam) return null;
  const e = data.exam;
  const who = data.children.find((c) => c.studentId === data.childId);
  return (
    <Card icon={CalendarDays} tone="accent" title="Next exam" aria-label="Next exam">
      <div className={styles.homeLines}>
        <p className={styles.strong}>{`${e.name}, ${rangeText(e.from, e.to)}`}</p>
        <p className={styles.small}>{`${who ? `${who.name}. ` : ''}${e.daysText}. ${e.ticket.ready ? 'The hall ticket is ready.' : 'The hall ticket is not ready yet.'}`}</p>
        {e.changes.length > 0 && <p className={styles.small}>{e.changes[0]?.text}</p>}
      </div>
      <ButtonLink to={data.childId ? `${PARENT_EXAMS_PATH}?child=${data.childId}` : PARENT_EXAMS_PATH}>Open the date sheet</ButtonLink>
    </Card>
  );
}

/** Flow 15a-2, screen a14: the date sheet card on Home for the exam cell and the teacher, and "Next exam" for a Parent. */
export function ExamHomeCards({ schoolId }: { schoolId: string }) {
  const workspace = useAppSelector(selectActiveWorkspace);
  if (workspace?.kind === 'parent') return <ParentCard />;
  if (schoolId !== '' && workspace?.kind === 'school') {
    const role = workspace.roleKey;
    return (
      <>
        {CARD_ROLES.includes(role) && <StaffHome schoolId={schoolId} />}
        {DUTY_CARD_ROLES.includes(role) && <ExamDutyCard schoolId={schoolId} />}
      </>
    );
  }
  return null;
}
