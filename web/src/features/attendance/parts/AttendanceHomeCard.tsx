import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { DailyDto, DivisionState, TodayCardDto, TodayDto } from '@/api/dto/attendance';
import { useGetAttendanceTodayQuery, useGetDailyQuery } from '@/api/endpoints/attendance';
import { useAppSelector } from '@/app/hooks';
import { Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import { HOLIDAY_TEXT } from '@/domain/attendance';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { registerPath } from '../attendanceUi';
import { periodsPath } from '../periodUi';
import styles from '../homeCard.module.css';

const LEADER_ROLES: readonly RoleKey[] = ['principal', 'vice_principal', 'administrative_officer', 'coordinator', 'section_head'];
const MAX_NAMES = 3;

/**
 * Flow 13b, screen B8: attendance on Home. A teacher sees "Attendance to mark" (each division of theirs with a button),
 * a leader or the office sees "Attendance today" (percent, divisions marked, the ones still open). Other roles see nothing.
 * The card never blocks Home: loading is a skeleton and a failure is one small retry line.
 */
export function AttendanceHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const schoolId = workspace?.kind === 'school' ? (workspace.school?.id ?? '') : '';
  if (!workspace || !schoolId) return null;
  if (workspace.roleKey === 'teacher') return <TeacherCard schoolId={schoolId} />;
  if (LEADER_ROLES.includes(workspace.roleKey)) return <LeaderCard schoolId={schoolId} office={workspace.roleKey === 'administrative_officer'} />;
  return null;
}

function Failed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className={styles.stack}>
      <p className={styles.muted}>{`${what} could not be loaded.`}</p>
      <div>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </div>
  );
}

/* ---------- 13c: leave and follow-ups waiting ---------- */

/** "3 leave requests waiting" and "2 follow-ups to call": a line each, only above 0, each a link to its screen. */
function WaitingLines({ schoolId, data }: { schoolId: string; data: TodayDto | undefined }) {
  if (!data) return null;
  const lines: { key: string; text: string; to: string }[] = [];
  if (data.leaveWaiting > 0) lines.push({ key: 'leave', text: `${data.leaveWaiting} leave ${data.leaveWaiting === 1 ? 'request' : 'requests'} waiting`, to: `/schools/${schoolId}/attendance/leave` });
  if (data.followupsToCall > 0) lines.push({ key: 'follow', text: `${data.followupsToCall} ${data.followupsToCall === 1 ? 'follow-up' : 'follow-ups'} to call`, to: `/schools/${schoolId}/attendance/follow-ups` });
  if (lines.length === 0) return null;
  return (
    <ul className={styles.waiting} aria-label="Waiting for you">
      {lines.map((l) => (
        <li key={l.key}>
          <Link to={l.to} className={styles.waitLink}>
            {l.text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Used by the leader card, which reads the daily dashboard: the counts come from the Today read (same cache as the teacher card). */
function LeaderWaiting({ schoolId }: { schoolId: string }) {
  const { data } = useGetAttendanceTodayQuery({ schoolId });
  return <WaitingLines schoolId={schoolId} data={data} />;
}

/* ---------- teacher: Attendance to mark ---------- */

/** "not marked, cut-off 10:30" or "marked, 37 present, 2 absent". */
function stateLine(c: TodayCardDto): string {
  const done = `${c.counts.present} present, ${c.counts.absent} absent`;
  const text: Record<DivisionState, string> = {
    not_marked: c.periodWise ? 'period-wise, filled from the first period' : `not marked, cut-off ${c.cutoff}`,
    marked: `marked, ${done}`,
    marked_late: `marked late, ${done}`,
    no_one: 'no one to mark',
    no_school: 'no school',
  };
  return text[c.state];
}

function TeacherCard({ schoolId }: { schoolId: string }) {
  const { data, isLoading, isError, refetch } = useGetAttendanceTodayQuery({ schoolId });
  const cards = (data?.cards ?? []).filter((c) => c.mine || c.canMark);
  // A teacher with no division sees no card.
  if (data && !data.noSchool && cards.length === 0) return null;
  let body: ReactNode;
  if (isLoading) body = <Skeleton lines={3} />;
  else if (isError || !data) body = <Failed what="Attendance" onRetry={() => void refetch()} />;
  else if (data.noSchool) body = <p className={styles.line}>{HOLIDAY_TEXT(data.noSchool)}</p>;
  else
    body = (
      <ul className={styles.list} aria-label="Divisions to mark">
        {cards.map((c) => {
          const open = c.state === 'marked' || c.state === 'marked_late';
          return (
            <li key={c.divisionId} className={styles.item}>
              <span className={styles.itemText}>
                <strong>{c.label}</strong>
                {`: ${stateLine(c)}`}
              </span>
              {c.periodWise ? (
                <ButtonLink to={periodsPath(schoolId)} size="sm" variant="primary">
                  My periods
                  <span className="sr-only">{` for ${c.label}`}</span>
                </ButtonLink>
              ) : (
                c.canMark && (
                  <ButtonLink to={registerPath(schoolId, c.divisionId)} size="sm" variant={open ? 'secondary' : 'primary'}>
                    {open ? 'Open' : 'Take attendance'}
                    <span className="sr-only">{` for ${c.label}`}</span>
                  </ButtonLink>
                )
              )}
            </li>
          );
        })}
      </ul>
    );
  return (
    <Card title="Attendance to mark">
      <div className={styles.stack}>
        {body}
        <WaitingLines schoolId={schoolId} data={data} />
      </div>
    </Card>
  );
}

/* ---------- leaders and office: Attendance today ---------- */

/** "5-A, 6-B, 7-C and 2 more". */
function namesText(labels: string[], total: number): string {
  const shown = labels.slice(0, MAX_NAMES).join(', ');
  const more = total - Math.min(labels.length, MAX_NAMES);
  return more > 0 ? `${shown} and ${more} more` : shown;
}

function LeaderCard({ schoolId, office }: { schoolId: string; office: boolean }) {
  const { data, isLoading, isError, refetch } = useGetDailyQuery({ schoolId });
  // Nothing to show: no year, or a role with no divisions in scope.
  if (data && !data.noSchool && (!data.tiles || data.tiles.divisions === 0)) return null;
  let body: ReactNode;
  if (isLoading) body = <Skeleton lines={3} />;
  else if (isError || !data) body = <Failed what="Attendance" onRetry={() => void refetch()} />;
  else if (data.noSchool) body = <p className={styles.line}>{HOLIDAY_TEXT(data.noSchool)}</p>;
  else if (data.tiles) body = <Today schoolId={schoolId} data={data} office={office} />;
  return <Card title="Attendance today">{body}</Card>;
}

function Today({ schoolId, data, office }: { schoolId: string; data: DailyDto; office: boolean }) {
  const t = data.tiles;
  if (!t) return null;
  const open = t.notMarked;
  const canMark = (divisionId: string): boolean => office && (data.rows.find((r) => r.divisionId === divisionId)?.canMark ?? data.canMark);
  const shown = open.slice(0, MAX_NAMES);
  const withButtons = office && shown.some((d) => canMark(d.divisionId));
  return (
    <div className={styles.stack}>
      <div className={styles.percentRow}>
        <span className={styles.percent}>{t.presentPercent}</span>
        <span className={styles.percentLabel}>present</span>
      </div>
      <p className={styles.line}>{`${t.marked} of ${t.divisions} divisions marked`}</p>
      {data.scopeNote && <p className={styles.muted}>{data.scopeNote}</p>}
      {open.length === 0 ? (
        <p className={styles.muted}>All divisions are marked.</p>
      ) : withButtons ? (
        <>
          <span className={styles.muted}>Not marked</span>
          <ul className={styles.list} aria-label="Divisions not marked">
            {shown.map((d) => (
              <li key={d.divisionId} className={styles.item}>
                <span className={styles.itemText}>
                  <strong>{d.label}</strong>
                </span>
                {canMark(d.divisionId) && (
                  <ButtonLink to={registerPath(schoolId, d.divisionId)} size="sm" variant="secondary">
                    Mark
                    <span className="sr-only">{` ${d.label}`}</span>
                  </ButtonLink>
                )}
              </li>
            ))}
          </ul>
          {open.length > MAX_NAMES && <p className={styles.muted}>{`and ${open.length - MAX_NAMES} more`}</p>}
        </>
      ) : (
        <p className={styles.line}>{`Not marked: ${namesText(open.map((d) => d.label), open.length)}`}</p>
      )}
      <LeaderWaiting schoolId={schoolId} />
      <div>
        <ButtonLink to={`/schools/${schoolId}/attendance`} size="sm" variant="secondary">
          Open daily attendance
        </ButtonLink>
      </div>
    </div>
  );
}
