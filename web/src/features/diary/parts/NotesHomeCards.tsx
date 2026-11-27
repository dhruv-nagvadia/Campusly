import { ClipboardCheck, HeartHandshake } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { NotesHomeDto } from '@/api/dto/diaryBehaviour';
import { useGetNotesHomeQuery } from '@/api/endpoints/diaryBehaviour';
import { useAppSelector } from '@/app/hooks';
import { Button, Card, Skeleton } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from './DiaryHome.module.css';
import { plural, schoolDays } from './noteHelpers';

/** Roles that read notes and can have a card on Home. Every other role (Trustee, Receptionist, ...) draws nothing and asks nothing. */
const CARD_ROLES: readonly RoleKey[] = ['teacher', 'coordinator', 'section_head', 'vice_principal', 'principal'];

/**
 * Flow 14b-III, screen B21 (the notes half): notes to parents on Home. A teacher sees notes waiting for a reply and returned notes (and, for a class
 * teacher, notes not seen); the Coordinator, Section Head and Vice Principal notes to check; the Principal this month's figures. Each card is a few links; a field the
 * server sends as null means the role has no such card. Loading is a skeleton, a failure one small retry line, and a card never blocks Home.
 */
export function NotesHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const roleKey = workspace?.kind === 'school' ? workspace.roleKey : null;
  const schoolId = roleKey !== null && CARD_ROLES.includes(roleKey) ? (workspace?.school?.id ?? '') : '';
  const { data, isLoading, isError, refetch } = useGetNotesHomeQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId) return null;

  if (isLoading) {
    return (
      <Card icon={HeartHandshake} tone="info" title="Notes to parents">
        <Skeleton lines={2} />
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card icon={HeartHandshake} tone="info" title="Notes to parents">
        <div className={styles.stack}>
          <p className={styles.muted}>Notes could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }
  return (
    <>
      <TeacherCard schoolId={schoolId} data={data} />
      <CheckCard schoolId={schoolId} data={data} />
      <PrincipalCard schoolId={schoolId} data={data} />
    </>
  );
}

function Line({ to, children, more }: { to: string; children: string; more: string }) {
  return (
    <Link className={styles.cardLink} to={to}>
      {children}
      <span className="sr-only">{` ${more}`}</span>
    </Link>
  );
}

const notes = (n: number): string => plural(n, 'note', 'notes');

/** A teacher: replies from parents, returned notes and, for a class teacher, notes the parents have not seen. */
function TeacherCard({ schoolId, data }: { schoolId: string; data: NotesHomeDto }) {
  if (data.needsReply === null && data.returned === null) return null;
  const base = `/schools/${schoolId}/diary/notes`;
  const nothing = !data.needsReply && !data.returned && !data.notSeenInClass;
  return (
    <Card icon={HeartHandshake} tone="info" title="Notes to parents">
      <div className={styles.stack}>
        {nothing && (
          <Line to={base} more="Open your notes">
            No notes need you right now.
          </Line>
        )}
        {data.needsReply ? (
          <Line to={`${base}?tab=needs_reply`} more="Open notes that need a reply">
            {`${notes(data.needsReply)} waiting for your reply.`}
          </Line>
        ) : null}
        {data.returned ? (
          <Line to={`${base}?tab=returned`} more="Open returned notes">
            {`${notes(data.returned)} returned for changes.`}
          </Line>
        ) : null}
        {data.notSeenInClass ? (
          <Line to={`${base}/class?view=not_seen`} more="Open notes not seen">
            {`${notes(data.notSeenInClass)} in your class not seen in ${schoolDays(data.notSeenDays)}.`}
          </Line>
        ) : null}
      </div>
    </Card>
  );
}

/** The Coordinator, Section Head and Vice Principal: notes waiting for their check. */
function CheckCard({ schoolId, data }: { schoolId: string; data: NotesHomeDto }) {
  if (data.toCheck === null) return null;
  return (
    <Card icon={ClipboardCheck} tone="warning" title="Notes to check">
      <Line to={`/schools/${schoolId}/diary?tab=check`} more="Open Check before sending">
        {data.toCheck === 0 ? 'No notes are waiting for your check.' : `${notes(data.toCheck)} waiting for your check.`}
      </Line>
    </Card>
  );
}

/** The Principal: this month's figures, with the notes waiting for approval and the notes not seen. */
function PrincipalCard({ schoolId, data }: { schoolId: string; data: NotesHomeDto }) {
  const m = data.month;
  if (!m) return null;
  const overview = `/schools/${schoolId}/diary?tab=notes`;
  return (
    <Card icon={HeartHandshake} tone="info" title={`Notes to parents, ${m.label}`}>
      <div className={styles.stack}>
        <Line to={overview} more="Open the notes overview">
          {`${notes(m.notes)} this month: ${m.appreciation} appreciation, ${m.behaviour} behaviour.`}
        </Line>
        <p className={styles.muted}>{m.acknowledgedPercent === null ? 'Nothing to measure yet.' : `${m.acknowledgedPercent}% acknowledged by parents.`}</p>
        {data.waitingForApproval !== null && (
          <Line to={`/schools/${schoolId}/diary?tab=check`} more="Open Check before sending">
            {data.waitingForApproval === 0 ? 'No note is waiting for approval.' : `${notes(data.waitingForApproval)} waiting for approval.`}
          </Line>
        )}
        {data.notSeenInSchool !== null && (
          <p className={styles.muted}>
            {data.notSeenInSchool === 0 ? `Every sent note was seen within ${schoolDays(data.notSeenDays)}.` : `${notes(data.notSeenInSchool)} not seen in ${schoolDays(data.notSeenDays)}.`}
          </p>
        )}
      </div>
    </Card>
  );
}
