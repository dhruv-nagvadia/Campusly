import { CalendarCheck, ClipboardCheck, GraduationCap, IndianRupee, Search, Shuffle, UserPlus, Users } from 'lucide-react';
import { useGetApprovalSummaryQuery } from '@/api/endpoints/approvals';
import { useGetDailyQuery } from '@/api/endpoints/attendance';
import { useGetCollectionDashboardQuery } from '@/api/endpoints/collection';
import { useGetSchoolQuery } from '@/api/endpoints/schools';
import { ButtonLink, StatCard } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import { AttendanceCard } from './dashboard/AttendanceCard';
import { FeeCollectionCard } from './dashboard/FeeCollectionCard';
import { WaitingCard } from './dashboard/WaitingCard';
import styles from './home.module.css';

/**
 * Top of the Principal Home (design brief, screen 2): the four numbers a Principal looks at first and quick actions. Each part reads its own endpoint, so one slow or failed read never
 * blocks the others.
 */
export function PrincipalOverview({ schoolId }: { schoolId: string }) {
  const school = useGetSchoolQuery(schoolId);
  const daily = useGetDailyQuery({ schoolId });
  const fees = useGetCollectionDashboardQuery({ schoolId });
  const approvals = useGetApprovalSummaryQuery();
  const waiting = approvals.data?.forYou ?? 0;
  const tiles = daily.data?.tiles;

  const attendance = daily.data?.noSchool
    ? { value: 'No school', context: 'Today is not a school day' }
    : tiles
      ? { value: tiles.presentPercent, context: `${tiles.marked} of ${tiles.divisions} divisions marked` }
      : { value: '-', context: 'Not marked yet' };

  return (
    <>
      <div className={styles.stats}>
        <StatCard
          label="Students"
          icon={GraduationCap}
          tone="accent"
          loading={school.isLoading}
          error={school.isError ? 'Could not load' : undefined}
          value={school.data?.counts.students.toLocaleString('en-IN')}
          context={school.data ? `${school.data.counts.divisions} divisions` : undefined}
          to="/school/students"
        />
        <StatCard
          label="Staff"
          icon={Users}
          tone="info"
          loading={school.isLoading}
          error={school.isError ? 'Could not load' : undefined}
          value={school.data?.counts.staff.toLocaleString('en-IN')}
          context="On the staff list"
          to="/school/staff"
        />
        <StatCard
          label="Attendance today"
          icon={CalendarCheck}
          tone="success"
          loading={daily.isLoading}
          error={daily.isError ? 'Could not load' : undefined}
          value={attendance.value}
          context={attendance.context}
          to="/school/attendance"
        />
        <StatCard
          label="Fees collected today"
          icon={IndianRupee}
          tone="warning"
          loading={fees.isLoading}
          error={fees.isError ? 'Could not load' : undefined}
          value={fees.data ? formatPaise(fees.data.today.total) : undefined}
          context={fees.data ? modesText(fees.data.today.byMode.map((m) => m.mode)) : undefined}
          to="/school/collection"
        />
      </div>
      <section className={styles.quickWrap} aria-labelledby="quick-actions">
        <h2 id="quick-actions" className={styles.quickTitle}>
          Quick actions
        </h2>
        <div className={styles.quick}>
          <ButtonLink to="/school/approvals" iconLeft={<ClipboardCheck size={16} aria-hidden="true" />}>
            {waiting > 0 ? `Review approvals (${waiting})` : 'View approvals'}
          </ButtonLink>
          <ButtonLink to="/school/students" variant="secondary" iconLeft={<Search size={16} aria-hidden="true" />}>
            Find student
          </ButtonLink>
          <ButtonLink to="/school/applications" variant="secondary" iconLeft={<UserPlus size={16} aria-hidden="true" />}>
            Admissions
          </ButtonLink>
          <ButtonLink to="/school/attendance" variant="secondary" iconLeft={<CalendarCheck size={16} aria-hidden="true" />}>
            Attendance
          </ButtonLink>
          <ButtonLink to="/school/substitutions" variant="secondary" iconLeft={<Shuffle size={16} aria-hidden="true" />}>
            Substitutions
          </ButtonLink>
        </div>
      </section>
    </>
  );
}

/** The three cards that need action today; they open the Home card wall, before every other card. */
export function PrincipalCards({ schoolId }: { schoolId: string }) {
  return (
    <>
      <WaitingCard approvalsPath="/school/approvals" />
      <AttendanceCard schoolId={schoolId} />
      <FeeCollectionCard schoolId={schoolId} />
    </>
  );
}

/** "Cash and UPI", "UPI, Cash and 4 more modes", or "Nothing collected yet today". */
function modesText(modes: string[]): string {
  if (modes.length === 0) return 'Nothing collected yet today';
  if (modes.length <= 2) return modes.join(' and ');
  return `${modes.slice(0, 2).join(', ')} and ${modes.length - 2} more modes`;
}
