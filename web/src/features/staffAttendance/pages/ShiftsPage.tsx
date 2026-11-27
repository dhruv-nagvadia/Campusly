import { Clock, Lock, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ShiftDto, ShiftsDto } from '@/api/dto/staffAttendance';
import { useGetShiftsQuery } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, EmptyState, PageHeader } from '@/components/ui';
import { dateText } from '@/domain/leave';
import { lateRuleText } from '@/domain/staffAttendance';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '../../fees/parts/today';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { SettingsCard } from '../parts/SettingsCard';
import { ShiftDrawer } from '../parts/ShiftDrawer';
import { StaffAttNav } from '../parts/StaffAttNav';
import styles from '../shifts.module.css';

const NO_MANAGE = 'Only the HR Executive can add or change shifts.';

const noShiftText = (n: number): string =>
  n === 1 ? '1 staff member has no shift. Their days show No shift until a shift covers them.' : `${n} staff have no shift. Their days show No shift until a shift covers them.`;

/** Flow 13d, screen D7: shifts, the late rule and the attendance settings of the school. */
export function ShiftsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Shifts and settings');
  const { data, isLoading, error, refetch } = useGetShiftsQuery({ schoolId });
  // `null` is closed, `{ shift: null }` adds a shift, `{ shift }` changes one.
  const [drawer, setDrawer] = useState<{ shift: ShiftDto | null } | null>(null);

  const denied = isApiError(error) && error.status === 403;
  const canManage = data?.can.manage ?? false;

  const header = (
    <PageHeader
      title="Shifts and settings"
      subtitle="Set when staff report, what counts as late or a half day, and where the campus is."
      actions={
        data && (
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!canManage} title={canManage ? undefined : NO_MANAGE} onClick={() => setDrawer({ shift: null })}>
            Add shift
          </Button>
        )
      }
    />
  );

  if (denied) {
    return (
      <div className={styles.page}>
        {header}
        <StaffAttNav schoolId={schoolId} />
        <EmptyState icon={Lock} title="You do not have access to staff attendance.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <StaffAttNav schoolId={schoolId} />
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            {!canManage && <p className={styles.reasonLine}>{NO_MANAGE}</p>}
            {data.staffWithoutShift > 0 && <Alert tone="warning">{noShiftText(data.staffWithoutShift)}</Alert>}
            <ShiftList data={data} onEdit={(shift) => setDrawer({ shift })} onAdd={() => setDrawer({ shift: null })} />
            <SettingsCard schoolId={schoolId} data={data} />
          </>
        )}
      </QueryState>

      {drawer && data && <ShiftDrawer key={drawer.shift?.id ?? 'new'} schoolId={schoolId} shift={drawer.shift} staffOptions={data.staffOptions} onClose={() => setDrawer(null)} />}
    </div>
  );
}

function ShiftList({ data, onEdit, onAdd }: { data: ShiftsDto; onEdit: (s: ShiftDto) => void; onAdd: () => void }) {
  const today = istDay();
  const canManage = data.can.manage;
  return (
    <section className={styles.stack} aria-labelledby="shifts-title">
      <div className={styles.sectionHead}>
        <h2 id="shifts-title" className={styles.sectionTitle}>
          Shifts
        </h2>
        <p className={styles.small}>{data.starterNote}</p>
      </div>
      {data.shifts.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No shifts yet."
          actions={
            <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!canManage} title={canManage ? undefined : NO_MANAGE} onClick={onAdd}>
              Add shift
            </Button>
          }
        >
          Add a shift so staff days get a status.
        </EmptyState>
      ) : (
        <ul className={styles.cards} aria-label="Shifts">
          {data.shifts.map((s) => (
            <li key={s.id}>
              <ShiftCard shift={s} future={s.effectiveFrom > today} canManage={canManage} onEdit={() => onEdit(s)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Fact({ label, value, wide, normal }: { label: string; value: string; wide?: boolean; normal?: boolean }) {
  return (
    <div className={wide ? `${styles.fact} ${styles.factWide}` : styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={normal ? styles.factValueNormal : styles.factValue}>{value}</dd>
    </div>
  );
}

function ShiftCard({ shift: s, future, canManage, onEdit }: { shift: ShiftDto; future: boolean; canManage: boolean; onEdit: () => void }) {
  return (
    <article className={styles.shiftCard}>
      <div className={styles.shiftHead}>
        <div className={styles.shiftName}>
          <h3 className={styles.shiftTitle}>{s.name}</h3>
          <ul className={styles.badges} aria-label="About this shift">
            <li>
              <Badge tone="accent">{s.appliesText}</Badge>
            </li>
            {future && (
              <li>
                <Badge tone="info">{`Starts ${dateText(s.effectiveFrom)}`}</Badge>
              </li>
            )}
          </ul>
        </div>
        <Button variant="secondary" size="sm" iconLeft={<Pencil size={14} aria-hidden="true" />} disabled={!canManage} title={canManage ? undefined : NO_MANAGE} onClick={onEdit}>
          Edit
          <span className="sr-only">{` ${s.name}`}</span>
        </Button>
      </div>
      <dl className={styles.facts}>
        <Fact label="Reports at" value={s.reportTime} />
        <Fact label="Ends at" value={s.endTime} />
        <Fact label="Grace" value={`${s.graceMin} minutes`} />
        <Fact label="Absence cut-off" value={s.cutoffTime} />
        <Fact label="Half day if first punch after" value={s.halfIfFirstAfter} />
        <Fact label="Half day if last punch before" value={s.halfIfLastBefore} />
        <Fact label="Late rule" value={lateRuleText(s.lateCount, s.lateEffect, s.lateCount)} wide normal />
        <Fact label="Effective from" value={dateText(s.effectiveFrom)} />
        <Fact label="People covered today" value={String(s.staffCount)} />
        {s.staffNames.length > 0 && <Fact label="Named people" value={s.staffNames.join(', ')} wide normal />}
      </dl>
    </article>
  );
}
