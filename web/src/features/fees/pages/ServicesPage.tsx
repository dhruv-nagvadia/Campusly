import { Bus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { EnrolmentDto, ServiceDto, ServicesDto } from '@/api/dto/services';
import { useGetEnrolmentsQuery, useGetServicesQuery, useSetServiceOfferedMutation } from '@/api/endpoints/services';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, Select, Skeleton, Switch, Tabs, TextField, useToast, type Column } from '@/components/ui';
import { DEPT_ONLY, FEES_FIXED, monthLabel, NO_SERVICES, ONLY_PRINCIPAL_SWITCHES, YEAR_CLOSED_SERVICE } from '@/domain/services';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { ChangeOptionModal, type EnrolmentRef } from '../parts/ChangeOptionModal';
import { EnrolModal } from '../parts/EnrolModal';
import { ServiceDrawer } from '../parts/ServiceDrawer';
import { BILLING_LABEL } from '../parts/serviceBits';
import { StopServiceModal } from '../parts/StopServiceModal';
import styles from '../fees.module.css';

type Tab = 'services' | 'enrolments';

const SUBTITLE = 'Optional services a family can choose, billed by the month for the months used.';
const DEPT_BANNER = 'You see the services of your department.';

const refOf = (r: EnrolmentDto): EnrolmentRef => ({ id: r.id, studentId: r.studentId, studentName: r.studentName, serviceId: r.serviceId, serviceName: r.serviceName, optionId: r.optionId, optionLabel: r.optionLabel, from: r.from, to: r.to });

/** Flow 11b, screen 22: the optional services a school sells, what each option costs, and who is enrolled. */
export function ServicesPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Services');
  const { data, isLoading, error, refetch } = useGetServicesQuery({ schoolId });
  const [tab, setTab] = useState<Tab>('services');
  const [drawer, setDrawer] = useState<{ service: ServiceDto | null } | null>(null);
  const [enrolling, setEnrolling] = useState<{ serviceId?: string } | null>(null);
  const [changing, setChanging] = useState<EnrolmentRef | null>(null);
  const [stopping, setStopping] = useState<EnrolmentRef | null>(null);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Services"
        subtitle={SUBTITLE}
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Fee structures', to: '/trust/fees' }, { label: 'Services' }] : undefined}
        actions={
          data && (data.can.add || data.can.act) ? (
            <div className={styles.pageActions}>
              {data.can.act && (
                <Button variant={data.can.add ? 'secondary' : 'primary'} disabled={!data.can.enrol} title={data.can.enrol ? undefined : YEAR_CLOSED_SERVICE} onClick={() => setEnrolling({})}>
                  Enrol a student
                </Button>
              )}
              {data.can.add && <Button onClick={() => setDrawer({ service: null })}>Add service</Button>}
            </div>
          ) : undefined
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.deptView && <Alert tone="info">{DEPT_BANNER}</Alert>}
            {data.reason && <Alert tone="info">{data.reason}</Alert>}
            {data.yearClosed && <Alert tone="warning">{YEAR_CLOSED_SERVICE}</Alert>}
            <div className={styles.tabsWrap}>
              <Tabs
                label="Services"
                items={[
                  { id: 'services', label: 'Services', count: data.services.length },
                  { id: 'enrolments', label: 'Enrolments' },
                ]}
                value={tab}
                onChange={(id) => setTab(id as Tab)}
              />
            </div>
            {tab === 'services' ? (
              <ServicesTab data={data} schoolId={schoolId} onAdd={() => setDrawer({ service: null })} onEdit={(s) => setDrawer({ service: s })} onEnrol={(s) => setEnrolling({ serviceId: s.id })} />
            ) : (
              <EnrolmentsTab data={data} schoolId={schoolId} onChange={setChanging} onStop={setStopping} />
            )}
          </>
        )}
      </QueryState>
      {drawer && data && <ServiceDrawer schoolId={schoolId} service={drawer.service} lookups={data} onClose={() => setDrawer(null)} />}
      {enrolling && <EnrolModal schoolId={schoolId} {...(enrolling.serviceId ? { serviceId: enrolling.serviceId } : {})} onClose={() => setEnrolling(null)} />}
      {changing && <ChangeOptionModal schoolId={schoolId} row={changing} onClose={() => setChanging(null)} />}
      {stopping && <StopServiceModal schoolId={schoolId} row={stopping} onClose={() => setStopping(null)} />}
    </div>
  );
}

/* ---------- services ---------- */

function OptionLines({ s }: { s: ServiceDto }) {
  return (
    <ul className={styles.optionLines} aria-label={`${s.name} options`}>
      {s.options.map((o) => (
        <li key={o.id} className={styles.small}>
          {`${o.label} ${formatPaise(o.fee)}${s.billing === 'monthly' ? ' per month' : ''}`}
        </li>
      ))}
    </ul>
  );
}

function ServicesTab({ data, schoolId, onAdd, onEdit, onEnrol }: { data: ServicesDto; schoolId: string; onAdd: () => void; onEdit: (s: ServiceDto) => void; onEnrol: (s: ServiceDto) => void }) {
  const toast = useToast();
  const [setOffered, { isLoading: switching }] = useSetServiceOfferedMutation();
  const flip = async (s: ServiceDto) => {
    try {
      await setOffered({ schoolId, serviceId: s.id, offered: !s.offered }).unwrap();
      toast(s.offered ? `${s.name} is not offered. Children already enrolled keep it.` : `${s.name} is offered`);
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  const offeredSwitch = (s: ServiceDto) => (
    <span title={data.can.switchOffered ? undefined : ONLY_PRINCIPAL_SWITCHES}>
      <Switch label="Offered" checked={s.offered} disabled={!data.can.switchOffered || switching} onChange={() => void flip(s)} />
    </span>
  );
  const buttons = (s: ServiceDto) => (
    <span className={styles.inline}>
      {data.can.add && (
        <Button size="sm" variant="secondary" onClick={() => onEdit(s)}>
          Edit
        </Button>
      )}
      {data.can.act && (
        <Button size="sm" variant="secondary" disabled={!s.can.enrol} title={s.can.enrol ? undefined : data.yearClosed ? YEAR_CLOSED_SERVICE : !s.offered ? 'Not offered' : DEPT_ONLY} onClick={() => onEnrol(s)}>
          Enrol a student
        </Button>
      )}
    </span>
  );
  const badges = (s: ServiceDto) => (
    <span className={styles.inline}>
      <Badge tone={s.offered ? 'success' : 'neutral'}>{s.offered ? 'Offered' : 'Not offered'}</Badge>
      {s.boarding && <Badge tone="accent">Boarding</Badge>}
    </span>
  );
  const columns: Column<ServiceDto>[] = [
    { key: 'name', header: 'Service', cell: (s) => <span className={styles.cellName}><strong>{s.name}</strong>{s.description && <span className={styles.small}>{s.description}</span>}{badges(s)}</span> },
    { key: 'dept', header: 'Department', cell: (s) => <span className={styles.cellName}>{s.departmentName}<span className={styles.small}>{s.headName ? `Head: ${s.headName}` : 'No head set'}</span></span> },
    { key: 'head', header: 'Fee head', cell: (s) => <span className={styles.cellName}>{s.feeHeadName}<span className={styles.small}>{s.accountName}</span></span> },
    { key: 'billing', header: 'Billing', cell: (s) => BILLING_LABEL[s.billing] },
    { key: 'options', header: 'Options', cell: (s) => <><OptionLines s={s} />{s.locked && <span className={styles.small}>{FEES_FIXED}</span>}</> },
    { key: 'enrolled', header: 'Enrolled', align: 'right', cell: (s) => <span className={styles.num}>{s.enrolled}</span> },
    { key: 'offered', header: 'Offered', cell: offeredSwitch },
    { key: 'act', header: 'Action', align: 'right', cell: buttons },
  ];

  if (data.services.length === 0) {
    return (
      <Card padded={false}>
        <EmptyState icon={Bus} title={NO_SERVICES} actions={data.can.add ? <Button onClick={onAdd}>Add service</Button> : undefined}>
          Add a service such as transport or lunch.
        </EmptyState>
      </Card>
    );
  }
  return (
    <Card padded={false}>
      <div className={styles.wideTableOnly}>
        <DataTable caption="Services" columns={columns} rows={data.services} rowKey={(s) => s.id} />
      </div>
      <div className={styles.wideCardsOnly}>
        {data.services.map((s) => (
          <div key={s.id} className={styles.itemCard}>
            <div className={styles.itemHead}>
              <span className={styles.cellName}>
                <strong>{s.name}</strong>
                <span className={styles.small}>{`${s.departmentName} · ${s.feeHeadName} · ${BILLING_LABEL[s.billing]}`}</span>
              </span>
              {badges(s)}
            </div>
            {s.description && <span className={styles.small}>{s.description}</span>}
            <OptionLines s={s} />
            <span className={styles.small}>{`${s.enrolled} enrolled${s.headName ? ` · Head: ${s.headName}` : ' · No head set'}`}</span>
            {s.locked && <span className={styles.small}>{FEES_FIXED}</span>}
            {offeredSwitch(s)}
            {!data.can.switchOffered && <span className={styles.small}>{ONLY_PRINCIPAL_SWITCHES}</span>}
            <div className={styles.cardActions}>{buttons(s)}</div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ---------- enrolments ---------- */

function EnrolmentsTab({ data, schoolId, onChange, onStop }: { data: ServicesDto; schoolId: string; onChange: (r: EnrolmentRef) => void; onStop: (r: EnrolmentRef) => void }) {
  const [serviceId, setServiceId] = useState('');
  const [status, setStatus] = useState('');
  const [classId, setClassId] = useState('');
  const [q, setQ] = useState('');
  const res = useGetEnrolmentsQuery({ schoolId, serviceId, status, classId, q: q.trim().length >= 2 ? q.trim() : '' });
  const rows = res.data?.rows ?? [];

  const actions = (r: EnrolmentDto) => {
    if (r.status !== 'Active' || !data.can.act) return null;
    const why = r.canAct ? undefined : data.yearClosed ? YEAR_CLOSED_SERVICE : DEPT_ONLY;
    return (
      <span className={styles.inline}>
        <Button size="sm" variant="secondary" disabled={!r.canAct} title={why} onClick={() => onChange(refOf(r))}>
          Change option
        </Button>
        <Button size="sm" variant="secondary" disabled={!r.canAct} title={why} onClick={() => onStop(refOf(r))}>
          Stop
        </Button>
      </span>
    );
  };
  const student = (r: EnrolmentDto) => (
    <span className={styles.cellName}>
      <Link to={`/schools/${schoolId}/students/${r.studentId}?tab=fees`}>{r.studentName}</Link>
      <span className={styles.small}>{`${r.admissionNo} · ${r.className}`}</span>
    </span>
  );
  const lastBilled = (r: EnrolmentDto) => (r.billing === 'one-time' ? 'Once' : monthLabel(r.to));
  const columns: Column<EnrolmentDto>[] = [
    { key: 'student', header: 'Student', cell: student },
    { key: 'service', header: 'Service', cell: (r) => r.serviceName },
    { key: 'option', header: 'Option', cell: (r) => <span className={styles.cellName}>{r.optionLabel}<span className={styles.small}>{`${formatPaise(r.fee)}${r.billing === 'monthly' ? ' per month' : ''}`}</span></span> },
    { key: 'from', header: 'From', cell: (r) => <span className={styles.num}>{monthLabel(r.from)}</span> },
    { key: 'to', header: 'Last month billed', cell: (r) => <span className={styles.num}>{lastBilled(r)}</span> },
    { key: 'status', header: 'Status', cell: (r) => <span className={styles.cellName}><Badge tone={r.status === 'Active' ? 'success' : 'neutral'}>{r.status}</Badge>{r.reason && <span className={styles.small}>{r.reason}</span>}</span> },
    { key: 'by', header: 'Entered by', cell: (r) => r.enteredBy },
    { key: 'act', header: 'Action', align: 'right', cell: actions },
  ];

  return (
    <div className={styles.stack}>
      <div className={styles.filterRow}>
        <Select label="Service" hideLabel value={serviceId} onChange={(e) => setServiceId(e.target.value)} options={[{ value: '', label: 'All services' }, ...data.services.map((s) => ({ value: s.id, label: s.name }))]} />
        <Select label="Status" hideLabel value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All statuses' }, { value: 'Active', label: 'Active' }, { value: 'Stopped', label: 'Stopped' }]} />
        <Select label="Class" hideLabel value={classId} onChange={(e) => setClassId(e.target.value)} options={[{ value: '', label: 'All classes' }, ...(res.data?.classes ?? []).map((c) => ({ value: c.id, label: c.label }))]} />
        <TextField label="Search students" hideLabel value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or admission number" />
      </div>
      <QueryState loading={res.isLoading} error={res.error} retry={() => void res.refetch()} lines={6}>
        <Card padded={false}>
          {res.isFetching && rows.length === 0 ? (
            <Skeleton lines={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon={Bus} title="No enrolments yet">
              {serviceId || status || classId || q ? 'No enrolment matches these filters.' : 'Enrol a student from the Services tab or from a child\'s Fees tab.'}
            </EmptyState>
          ) : (
            <>
              <div className={styles.wideTableOnly}>
                <DataTable caption="Enrolments" columns={columns} rows={rows} rowKey={(r) => r.id} />
              </div>
              <div className={styles.wideCardsOnly}>
                {rows.map((r) => (
                  <div key={r.id} className={styles.itemCard}>
                    <div className={styles.itemHead}>
                      {student(r)}
                      <Badge tone={r.status === 'Active' ? 'success' : 'neutral'}>{r.status}</Badge>
                    </div>
                    <span className={styles.small}>{`${r.serviceName} · ${r.optionLabel} ${formatPaise(r.fee)}${r.billing === 'monthly' ? ' per month' : ''}`}</span>
                    <span className={styles.small}>{`From ${monthLabel(r.from)} · Last month billed ${lastBilled(r)} · ${r.enteredBy}`}</span>
                    {r.reason && <span className={styles.small}>{r.reason}</span>}
                    {actions(r) && <div className={styles.cardActions}>{actions(r)}</div>}
                  </div>
                ))}
              </div>
              {(res.data?.total ?? 0) > rows.length && <p className={styles.small} style={{ padding: 'var(--space-12)' }}>{`Showing ${rows.length} of ${res.data?.total}. Use the filters to narrow the list.`}</p>}
            </>
          )}
        </Card>
      </QueryState>
    </div>
  );
}
