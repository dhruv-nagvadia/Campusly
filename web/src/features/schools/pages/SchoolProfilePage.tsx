import { CheckCircle2, Circle } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import type { SchoolDto } from '@/api/dto/school';
import { useGetSchoolQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, KeyValueList, PageHeader, ProgressBar } from '@/components/ui';
import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { ARCHIVED_BANNER, CAMPUS_LABELS, INTAKE_LABELS, MANAGEMENT_LABELS, monthName, rangeLabel, receiptNumber, admissionNumber } from '@/domain/school';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { BillingStateBadge } from '@/features/billing/parts/BillingStateBadge';
import { CancelPurchaseModal } from '@/features/billing/parts/CancelPurchaseModal';
import { EnterpriseRequestModal } from '@/features/billing/parts/EnterpriseRequestModal';
import { periodText } from '@/features/billing/billingLabels';
import { StudentsCard } from '@/features/students/parts/StudentsCard';
import { ArchiveModal } from '../parts/ArchiveModal';
import { EditSchoolDrawer } from '../parts/EditSchoolDrawer';
import { GoLiveModal } from '../parts/GoLiveModal';
import { SchoolStatusBadge } from '../parts/SchoolStatusBadge';
import styles from '../schools.module.css';

type Dialog = 'edit' | 'golive' | 'archive' | 'restore' | 'cancel' | 'quote' | null;

/** Flow 4, screen 6: School profile. Facts, identifiers, timings, leadership and where the school stands. */
export function SchoolProfilePage() {
  const { schoolId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetSchoolQuery(schoolId);
  useDocumentTitle(data?.name ?? 'School profile');

  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Profile school={data} />}
      </QueryState>
    </div>
  );
}

function Profile({ school }: { school: SchoolDto }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const workspace = useAppSelector(selectActiveWorkspace);
  const isTrust = workspace?.kind === 'trust';
  const { can } = school;
  const archived = school.status === 'archived';
  const close = () => setDialog(null);

  const ready = school.readiness.done >= school.readiness.total && school.readiness.total > 0;
  const nothingToChange = can.edit === 'none' && can.settings === 'none' && !can.goLive && !can.archive && !can.restore;
  const leadershipTo = isTrust ? `/schools/${school.id}/leadership` : '/school/leadership';

  return (
    <>
      <PageHeader
        title={school.name}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: school.name }] : undefined}
        subtitle={
          <span className={styles.schoolHeading}>
            <SchoolStatusBadge status={school.status} />
            <span>
              {school.code} · {school.city}
            </span>
          </span>
        }
        actions={
          !archived && (can.edit !== 'none' || can.goLive) ? (
            <div className={styles.pageActions}>
              {can.edit !== 'none' && (
                <Button variant="secondary" onClick={() => setDialog('edit')}>
                  Edit details
                </Button>
              )}
              {can.goLive && school.status === 'setting_up' && <Button onClick={() => setDialog('golive')}>Mark Live</Button>}
            </div>
          ) : undefined
        }
      />

      {archived && <Alert tone="warning">{ARCHIVED_BANNER}</Alert>}
      {nothingToChange && !archived && <Alert tone="info">You can view this school but not change it.</Alert>}

      <div className={styles.cols}>
        <Card title="Details">
          <KeyValueList
            items={[
              { label: 'School name', value: school.name },
              { label: 'Short code', value: school.code },
              { label: 'Address', value: school.address ? [...new Set([school.address, school.city, school.district, school.state, school.pin].filter(Boolean))].join(', ') : '' },
              { label: 'Phone', value: school.phone },
              { label: 'Email', value: school.email },
              { label: 'Logo', value: school.logoName },
              { label: 'Part of', value: school.organizationName },
            ]}
          />
        </Card>

        <Card title="Boards and classes">
          <div className={styles.stack}>
            <ul className={styles.rangeList}>
              {school.ranges.map((r, i) => (
                <li key={i}>{rangeLabel(r)}</li>
              ))}
            </ul>
            <KeyValueList
              items={[
                { label: 'Management', value: MANAGEMENT_LABELS[school.management] },
                { label: 'Campus', value: CAMPUS_LABELS[school.campus] },
                { label: 'Students', value: INTAKE_LABELS[school.intake] },
              ]}
            />
          </div>
        </Card>

        <Card title="Identifiers" actions={school.udiseMissing && !archived ? <Badge tone="warning">UDISE missing</Badge> : undefined}>
          <div className={styles.stack}>
            {school.udiseSharedWith && <Alert tone="warning">The same UDISE+ code is used by {school.udiseSharedWith}. Check that both are correct.</Alert>}
            <KeyValueList
              items={[
                { label: 'UDISE+ code', value: school.udise },
                { label: 'Affiliation number', value: school.affiliationNo },
                { label: 'School code', value: school.schoolCode },
                { label: 'Recognition number', value: school.recognitionNo },
                { label: 'Recognition date', value: school.recognitionDate ? formatDate(school.recognitionDate) : '' },
              ]}
            />
          </div>
        </Card>

        <Card
          title="Timings and numbering"
          actions={
            can.settings !== 'none' && !archived ? (
              <ButtonLink to={`/schools/${school.id}/settings`} size="sm" variant="secondary">
                {can.settings === 'full' ? 'School settings' : 'Change timings'}
              </ButtonLink>
            ) : undefined
          }
        >
          <KeyValueList
            items={[
              { label: 'Working days', value: school.settings.workingDays.join(', ') },
              { label: 'School hours', value: `${school.settings.startTime} to ${school.settings.endTime}` },
              { label: 'Academic year', value: school.academicYear ? `${school.academicYear}, starts in ${monthName(school.settings.yearStartMonth)}` : `Starts in ${monthName(school.settings.yearStartMonth)}` },
              { label: 'Admission number', value: admissionNumber(school.settings.admissionFormat, new Date().getFullYear()) },
              { label: 'Receipt number', value: receiptNumber(school.settings.receiptPrefix, school.settings.receiptStart) },
            ]}
          />
        </Card>

        <Card
          title="Leadership"
          actions={
            <ButtonLink to={leadershipTo} size="sm" variant="secondary">
              {can.managePrincipal || can.manageLeaders ? 'Manage' : 'View'}
            </ButtonLink>
          }
        >
          <div className={styles.stack}>
            {school.principal ? (
              <p>
                <strong>{school.principal.name}</strong>, Principal since {formatDate(school.principal.since)}
              </p>
            ) : (
              <p className={styles.muted}>No Principal yet. Assign one so the school can finish setup.</p>
            )}
            <p className={styles.muted}>
              {school.leadersCount === 0 ? 'No other leaders yet.' : `${school.leadersCount} other ${school.leadersCount === 1 ? 'leader' : 'leaders'}.`}
            </p>
          </div>
        </Card>

        <Card title="Staff and departments">
          <div className={styles.stack}>
            <p>
              <strong>{school.counts.staff}</strong> {school.counts.staff === 1 ? 'person' : 'people'} on the staff.
            </p>
            <div className={styles.inline}>
              <ButtonLink to={`/schools/${school.id}/staff`} size="sm" variant="secondary">
                Staff
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/departments`} size="sm" variant="secondary">
                Departments
              </ButtonLink>
            </div>
          </div>
        </Card>

        <StudentsCard schoolId={school.id} />

        <Card title="Academic year and classes">
          <div className={styles.stack}>
            <p>
              {school.academicYear ? (
                <>
                  Current year <strong>{school.academicYear}</strong>, with <strong>{school.counts.divisions}</strong> {school.counts.divisions === 1 ? 'division' : 'divisions'}.
                </>
              ) : (
                'No Current academic year yet.'
              )}
            </p>
            <div className={styles.inline}>
              <ButtonLink to={`/schools/${school.id}/years`} size="sm" variant="secondary">
                Academic years
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/classes`} size="sm" variant="secondary">
                Classes
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/subjects`} size="sm" variant="secondary">
                Subjects
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/rooms`} size="sm" variant="secondary">
                Rooms
              </ButtonLink>
            </div>
          </div>
        </Card>

        <Card title="Teachers and timetable">
          <div className={styles.stack}>
            <p>Give each division its class teacher and subject teachers, set the bell schedule, then build and publish the timetable.</p>
            <div className={styles.inline}>
              <ButtonLink to={`/schools/${school.id}/allocation`} size="sm" variant="secondary">
                Teacher allocation
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/bell-schedules`} size="sm" variant="secondary">
                Bell schedules
              </ButtonLink>
              <ButtonLink to={`/schools/${school.id}/timetable`} size="sm" variant="secondary">
                Timetable
              </ButtonLink>
            </div>
          </div>
        </Card>

        <Card
          title="Subscription"
          actions={
            isTrust ? (
              <ButtonLink to="/trust/billing" size="sm" variant="secondary">
                Billing
              </ButtonLink>
            ) : undefined
          }
        >
          <div className={styles.stack}>
            {['grace', 'blocked'].includes(school.billing.state) && (
              <Alert tone="danger">
                {school.billing.state === 'grace'
                  ? 'This school is read-only until the subscription is paid.'
                  : 'This school is blocked until the subscription is paid. The data is kept.'}
              </Alert>
            )}
            {school.billing.slab.over !== 'none' && (
              <Alert tone={school.billing.slab.over === 'upgrade' ? 'warning' : 'info'}>
                {school.billing.slab.over === 'upgrade'
                  ? `${school.billing.slab.studentsNow.toLocaleString('en-IN')} students is more than the plan covers. The next plan applies at renewal.`
                  : `${school.billing.slab.studentsNow.toLocaleString('en-IN')} students is a little over the plan. This is allowed for now.`}
              </Alert>
            )}
            <KeyValueList
              items={[
                { label: 'Status', value: <BillingStateBadge state={school.billing.state} /> },
                { label: 'Plan', value: school.billing.planName ? `${school.billing.planName} (${school.billing.students.toLocaleString('en-IN')} students now)` : '' },
                { label: 'Add-ons', value: school.billing.addOns.map((a) => (a.quantity > 1 ? `${a.name} x ${a.quantity}` : a.name)).join(', ') },
                { label: 'Paid on', value: school.billing.paidAt ? formatDate(school.billing.paidAt) : '' },
                { label: 'Year runs', value: school.billing.startsOn && school.billing.endsOn ? `${formatDate(school.billing.startsOn)} to ${formatDate(school.billing.endsOn)}` : '' },
              ]}
            />
            <p className={styles.muted}>{periodText(school.billing)}</p>
            {school.can.pay && (school.billing.pay || school.billing.cancelUntil || school.billing.state === 'awaiting_quote') && (
              <div className={styles.inline}>
                {school.billing.pay && <ButtonLink to={`/trust/billing/pay/${school.id}`}>{school.billing.pay.label}</ButtonLink>}
                {school.billing.state === 'awaiting_quote' && !school.billing.pay && (
                  <Button variant="secondary" onClick={() => setDialog('quote')}>
                    Ask for price
                  </Button>
                )}
                {school.billing.cancelUntil && (
                  <Button variant="ghost" onClick={() => setDialog('cancel')}>
                    Cancel purchase
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>

        <Card title="Status and setup">
          <div className={styles.stack}>
            <div className={styles.statusGrid}>
              <Stat label="Students" value={school.counts.students} />
              <Stat label="Staff" value={school.counts.staff} />
              <Stat label="Divisions" value={school.counts.divisions} />
            </div>
            <div className={styles.stack}>
              <span>
                Setup checklist: {school.readiness.done} of {school.readiness.total} done
              </span>
              <ProgressBar value={school.readiness.done} max={school.readiness.total} label="Setup progress" tone={ready ? 'success' : 'accent'} />
              <div className={styles.inline}>
                <ButtonLink to={`/schools/${school.id}/setup`} size="sm" variant="secondary">
                  Open setup checklist
                </ButtonLink>
                {isTrust && (
                  <ButtonLink to={`/schools/${school.id}/exams`} size="sm" variant="secondary">
                    Exams
                  </ButtonLink>
                )}
              </div>
            </div>
            <ul className={styles.checkList}>
              <Check ok={!school.udiseMissing} label="UDISE+ code added" />
              <Check ok={!!school.principal} label="Principal assigned" />
              <Check ok={ready} label="Setup checklist complete" />
            </ul>
            <p className={styles.small}>
              {school.loaded.departments} departments and {school.loaded.subjects} subjects loaded.
              {school.createdAt ? ` Created on ${formatDate(school.createdAt)}.` : ''}
            </p>
            {(can.archive || can.restore) && (
              <div className={styles.inline}>
                {can.archive && !archived && (
                  <Button variant="secondary" onClick={() => setDialog('archive')}>
                    Archive school
                  </Button>
                )}
                {can.restore && archived && <Button onClick={() => setDialog('restore')}>Restore school</Button>}
              </div>
            )}
          </div>
        </Card>
      </div>

      {dialog === 'edit' && <EditSchoolDrawer school={school} onClose={close} />}
      {dialog === 'golive' && <GoLiveModal school={school} onClose={close} />}
      {dialog === 'archive' && <ArchiveModal school={school} mode="archive" onClose={close} />}
      {dialog === 'restore' && <ArchiveModal school={school} mode="restore" onClose={close} />}
      {dialog === 'cancel' && <CancelPurchaseModal billing={school.billing} onClose={close} />}
      {dialog === 'quote' && <EnterpriseRequestModal schoolName={school.name} students={school.billing.students} onClose={close} />}
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statNumber}>{value.toLocaleString('en-IN')}</span>
      <span className={styles.small}>{label}</span>
    </div>
  );
}

function Check({ ok, label }: { ok: boolean; label: string }) {
  const Icon = ok ? CheckCircle2 : Circle;
  return (
    <li className={styles.checkItem}>
      <Icon size={18} className={`${styles.checkIcon} ${ok ? styles.checkOk : styles.checkNo}`} aria-hidden="true" />
      <span>
        {label}
        <span className="sr-only">{ok ? ': done' : ': not done'}</span>
      </span>
    </li>
  );
}
