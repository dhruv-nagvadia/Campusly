import { UserCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { StaffAttHomeDto } from '@/api/dto/staffAttendance';
import { useGetStaffAttHomeQuery } from '@/api/endpoints/staffAttendance';
import { useAppSelector } from '@/app/hooks';
import { Button, ButtonLink, Card, Skeleton } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from '../homeCard.module.css';
import { PunchCardBody } from './PunchCardBody';

/**
 * Flow 13d, screen D3: staff attendance on Home. Everyone with a staff record sees "My attendance today" with Punch in and Punch out;
 * HR, Principal, Vice Principal and the Administrative Officer also see "Staff today". Anyone else sees nothing.
 * The card never blocks Home: loading is a skeleton and a failure is one small retry line.
 */
export function StaffAttendanceHomeCard() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const mine = workspace?.kind === 'school' && workspace.roleKey !== 'parent' && workspace.roleKey !== 'student';
  const schoolId = mine ? (workspace.school?.id ?? '') : '';
  const { data, isLoading, isError, refetch } = useGetStaffAttHomeQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId) return null;

  if (isLoading) {
    return (
      <Card icon={UserCheck} tone="success" title="My attendance today">
        <Skeleton lines={3} />
      </Card>
    );
  }
  if (isError || !data) {
    return (
      <Card icon={Users} tone="info" title="Staff attendance">
        <div className={styles.stack}>
          <p className={styles.muted}>Staff attendance could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }
  if (!data.mine && !data.school) return null;

  return (
    <>
      {data.mine && (
        <Card
          icon={UserCheck} tone="success" title="My attendance today"
          actions={
            <ButtonLink to={`/schools/${schoolId}/staff-attendance/me`} size="sm" variant="secondary">
              Open
              <span className="sr-only"> my attendance</span>
            </ButtonLink>
          }
        >
          <PunchCardBody schoolId={schoolId} card={data.mine} openTo={`/schools/${schoolId}/staff-attendance/me`} />
        </Card>
      )}
      {data.school && <StaffToday schoolId={schoolId} school={data.school} />}
    </>
  );
}

function StaffToday({ schoolId, school }: { schoolId: string; school: NonNullable<StaffAttHomeDto['school']> }) {
  const today = `/schools/${schoolId}/staff-attendance`;
  const tiles: { label: string; value: number; sub?: string | undefined; link?: boolean }[] = [
    { label: 'Present', value: school.present, sub: school.late > 0 ? `${school.late} late` : undefined },
    { label: 'On leave', value: school.onLeave },
    { label: 'Not punched', value: school.notPunched, link: school.notPunched > 0 },
    { label: 'Total staff', value: school.total },
  ];
  return (
    <Card icon={Users} tone="info" title="Staff today">
      <div className={styles.stack}>
        <ul className={styles.tiles} aria-label="Staff today">
          {tiles.map((t) => (
            <li key={t.label} className={styles.tile}>
              <span className={styles.tileLabel}>{t.label}</span>
              {t.link ? (
                <Link to={`${today}?status=${encodeURIComponent('Not punched')}`} className={styles.tileLink}>
                  {t.value}
                  <span className="sr-only">{` not punched. Open staff attendance`}</span>
                </Link>
              ) : (
                <span className={styles.tileValue}>{t.value}</span>
              )}
              {t.sub && <span className={styles.tileSub}>{t.sub}</span>}
            </li>
          ))}
        </ul>
        {school.reviewCount > 0 && (
          <Link to={`${today}?review=1`} className={styles.waitLink}>
            {`${school.reviewCount} ${school.reviewCount === 1 ? 'punch' : 'punches'} for review`}
          </Link>
        )}
        <div>
          <ButtonLink to={today} size="sm" variant="secondary">
            Open staff attendance
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
