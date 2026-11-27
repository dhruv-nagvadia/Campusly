import { CalendarCheck, ChevronRight, FileText, Phone, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetAttendanceTodayQuery, useGetDailyQuery } from '@/api/endpoints/attendance';
import { ButtonLink, Card, ProgressBar, Skeleton } from '@/components/ui';
import { HOLIDAY_TEXT } from '@/domain/attendance';
import { CaughtUp, Failed } from './DashStates';
import styles from './dashboard.module.css';

const MAX_NAMES = 3;

/** Principal Home: today's attendance, the divisions still open, then leave requests and follow-ups waiting. */
export function AttendanceCard({ schoolId }: { schoolId: string }) {
  const daily = useGetDailyQuery({ schoolId });
  const today = useGetAttendanceTodayQuery({ schoolId });
  const t = daily.data?.tiles;
  const base = `/schools/${schoolId}/attendance`;

  let body;
  if (daily.isLoading) body = <Skeleton lines={4} />;
  else if (daily.isError || !daily.data) body = <Failed what="Attendance" onRetry={() => void daily.refetch()} />;
  else if (daily.data.noSchool) body = <p className={styles.muted}>{HOLIDAY_TEXT(daily.data.noSchool)}</p>;
  else if (!t || t.divisions === 0) body = <CaughtUp text="No divisions to mark today." />;
  else {
    const open = t.notMarked;
    const waiting = today.data;
    body = (
      <div className={styles.stack}>
        <div>
          <p className={styles.bigLine}>
            <span className={styles.bigSuccess}>{t.presentPercent}</span> present
          </p>
          <p className={styles.muted}>{`${t.marked} of ${t.divisions} divisions marked`}</p>
        </div>
        <ProgressBar value={t.marked} max={t.divisions} label="Divisions marked" tone="success" />
        {open.length > 0 ? (
          <div className={styles.alertRow}>
            <TriangleAlert size={16} aria-hidden="true" className={styles.alertIcon} />
            <span className={styles.alertText}>
              {`Not marked: ${open
                .slice(0, MAX_NAMES)
                .map((d) => d.label)
                .join(', ')}${open.length > MAX_NAMES ? ` and ${open.length - MAX_NAMES} more` : ''}`}
            </span>
            <ButtonLink to={base} size="sm" variant="secondary">
              Mark now
            </ButtonLink>
          </div>
        ) : (
          <p className={styles.muted}>All divisions are marked.</p>
        )}
        {waiting && (waiting.leaveWaiting > 0 || waiting.followupsToCall > 0) && (
          <ul className={styles.linkRows}>
            {waiting.leaveWaiting > 0 && (
              <li>
                <Link to={`${base}/leave`} className={styles.linkRow}>
                  <FileText size={16} aria-hidden="true" />
                  <span>{`${waiting.leaveWaiting} leave ${waiting.leaveWaiting === 1 ? 'request' : 'requests'} waiting`}</span>
                  <ChevronRight size={16} aria-hidden="true" className={styles.linkChevron} />
                </Link>
              </li>
            )}
            {waiting.followupsToCall > 0 && (
              <li>
                <Link to={`${base}/follow-ups`} className={styles.linkRow}>
                  <Phone size={16} aria-hidden="true" />
                  <span>{`${waiting.followupsToCall} ${waiting.followupsToCall === 1 ? 'follow-up' : 'follow-ups'} to call`}</span>
                  <ChevronRight size={16} aria-hidden="true" className={styles.linkChevron} />
                </Link>
              </li>
            )}
          </ul>
        )}
      </div>
    );
  }
  return (
    <Card icon={CalendarCheck} tone="success" title="Attendance today" actions={<Link to={base} aria-label="Open daily attendance" className={styles.headerLink}><ChevronRight size={18} aria-hidden="true" /></Link>}>
      {body}
    </Card>
  );
}
