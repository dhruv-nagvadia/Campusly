import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetMyLeaveQuery } from '@/api/endpoints/leave';
import { useAppSelector } from '@/app/hooks';
import { Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { LeaveStatusBadge, daysLabel, rangeText } from '../leaveUi';
import styles from '../leave.module.css';

/** Flow 13a: "My leave" on Home for every school role that has a staff record: balances in one line, what is coming up, and the way to apply. */
export function LeaveHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const mine = workspace?.kind === 'school' && workspace.roleKey !== 'parent' && workspace.roleKey !== 'student';
  const schoolId = workspace?.school?.id ?? '';
  const { data, isLoading, isError, refetch } = useGetMyLeaveQuery({ schoolId }, { skip: !mine || !schoolId });
  if (!mine) return null;
  if (data && !data.staff) return null;
  const balances = (data?.tiles ?? []).filter((t) => t.usesBalance && !t.statutory && t.eligible && (t.quota ?? 0) > 0);
  const waiting = (data?.rows ?? []).filter((r) => r.status === 'Pending' || r.status === 'Info requested');
  return (
    <Card
      icon={CalendarDays} tone="accent" title="My leave"
      actions={
        <ButtonLink to={`/schools/${schoolId}/leave`} size="sm" variant="secondary">
          Open
        </ButtonLink>
      }
    >
      {isLoading ? (
        <Skeleton lines={3} />
      ) : isError || !data ? (
        <div className={styles.stack}>
          <p className={styles.muted}>Leave could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.stack}>
          {balances.length > 0 && <p style={{ margin: 0 }}>{balances.map((t) => `${t.left} ${t.code} left`).join(' · ')}</p>}
          {data.upcoming ? (
            <span className={styles.inline}>
              <span>
                Coming up: {rangeText(data.upcoming.from, data.upcoming.to)} ({daysLabel(data.upcoming.days)})
              </span>
              <LeaveStatusBadge status={data.upcoming.status} />
            </span>
          ) : (
            <span className={styles.small}>No leave coming up.</span>
          )}
          {waiting.length > 0 && (
            <Link to={`/schools/${schoolId}/leave?open=${waiting[0]?.id ?? ""}`}>
              {waiting.length === 1 ? '1 request is waiting for a decision' : `${waiting.length} requests are waiting for a decision`}
            </Link>
          )}
          {data.can.apply && (
            <div>
              <ButtonLink to={`/schools/${schoolId}/leave?apply=1`} size="sm">
                Apply for leave
              </ButtonLink>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
