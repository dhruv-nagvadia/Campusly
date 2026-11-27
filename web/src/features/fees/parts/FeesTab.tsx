import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlanFineDto, PlanInstalmentDto, PlanItemDto, StudentFeePlanDto } from '@/api/dto/fees';
import { useGetStudentFeePlanQuery } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, KeyValueList, Select } from '@/components/ui';
import type { PlanServiceDto } from '@/api/dto/services';
import { CATEGORY_LABELS } from '@/domain/fees';
import { monthLabel } from '@/domain/services';
import { formatDate, formatPaise } from '@/lib/format';
import { ChargeDrawer } from './ChargeDrawer';
import { ChangeOptionModal, type EnrolmentRef } from './ChangeOptionModal';
import { EnrolModal } from './EnrolModal';
import { FeeCategoryDrawer } from './FeeCategoryDrawer';
import { GrantDrawer } from './GrantDrawer';
import { LedgerSection } from './LedgerSection';
import { collectPath } from './ReceiptBits';
import { RefundDrawer } from './RefundDrawer';
import { StopServiceModal } from './StopServiceModal';
import { FINE_PAID_TEXT, WaiveFineModal } from './WaiveFineModal';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  studentId: string;
}

/** Flow 11, screen 19: a child's dues on one screen, per instalment, with concessions, what is paid and what is left. */
export function FeesTab({ schoolId, studentId }: Props) {
  const [yearId, setYearId] = useState('');
  const { data, isLoading, error, refetch } = useGetStudentFeePlanQuery({
    schoolId,
    studentId,
    yearId,
  });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
      {data && <Plan data={data} schoolId={schoolId} onYear={setYearId} />}
    </QueryState>
  );
}

function Plan({
  data,
  schoolId,
  onYear,
}: {
  data: StudentFeePlanDto;
  schoolId: string;
  onYear: (id: string) => void;
}) {
  const [granting, setGranting] = useState(false);
  const [category, setCategory] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [changing, setChanging] = useState<EnrolmentRef | null>(null);
  const [stopping, setStopping] = useState<EnrolmentRef | null>(null);
  const [charging, setCharging] = useState(false);
  const [refunding, setRefunding] = useState<string | null>(null);
  const [waiving, setWaiving] = useState<PlanFineDto | null>(null);
  const year = data.year;
  return (
    <div className={styles.stack}>
      <div
        className={styles.inline}
        style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}
      >
        {data.years.length > 1 ? (
          <div style={{ minWidth: 220 }}>
            <Select
              label="Academic year"
              value={year?.id ?? ''}
              onChange={(e) => onYear(e.target.value)}
              options={data.years.map((y) => ({
                value: y.id,
                label: `${y.name} (${y.status === 'current' ? 'Current' : y.status === 'upcoming' ? 'Upcoming' : 'Closed'})`,
              }))}
            />
          </div>
        ) : (
          <span className={styles.muted}>{year ? `Fees for ${year.name}` : 'Fees'}</span>
        )}
        <span className={styles.inline}>
          {data.can.collect && (
            <ButtonLink to={collectPath(schoolId, data.studentId)}>Collect fees</ButtonLink>
          )}
          {data.can.charge && (
            <Button variant="secondary" onClick={() => setCharging(true)}>
              Add a charge
            </Button>
          )}
          {data.can.refund && (
            <Button variant="secondary" onClick={() => setRefunding('')}>
              Refund
            </Button>
          )}
          {data.can.grant && <Button onClick={() => setGranting(true)}>Grant a concession</Button>}
          {data.can.editCategory && (
            <Button variant="secondary" onClick={() => setCategory(true)}>
              Edit fee category
            </Button>
          )}
        </span>
      </div>
      {data.reason && <Alert tone="info">{data.reason}</Alert>}
      {data.warning && <Alert tone="warning">{data.warning}</Alert>}
      {!year ? (
        <Alert tone="info">This student has no enrolment yet, so there are no fees to show.</Alert>
      ) : (
        <>
          <Card>
            <KeyValueList
              items={[
                {
                  label: 'Structure',
                  value: data.structure ? (
                    <Link
                      to={`/schools/${schoolId}/fees/structures/${data.structure.id}`}
                    >{`${data.structure.name} (version ${data.structure.version})`}</Link>
                  ) : (
                    'None approved'
                  ),
                },
                { label: 'Class', value: data.className },
                { label: 'Category used', value: CATEGORY_LABELS[data.category] },
                { label: 'Joined this year', value: data.joinedThisYear ? 'Yes' : 'No' },
              ]}
            />
          </Card>
          <div className={styles.kpis}>
            <Kpi label="Fees" value={data.totals.amount} />
            <Kpi label="Concessions" value={data.totals.concession} />
            <Kpi label="Paid" value={data.totals.paid} />
            <Kpi label="Balance" value={data.totals.balance} />
          </div>
          {(data.services.length > 0 || data.can.enrolService) && <ServicesCard data={data} onEnrol={() => setEnrolling(true)} onChange={setChanging} onStop={setStopping} />}
          {data.credit > 0 && (
            <Alert tone="success" title="Credit">
              {`${formatPaise(data.credit)} is held as credit and is set against the next dues.`}
            </Alert>
          )}
          {data.chips.length > 0 && (
            <div className={styles.stackTight}>
              <ul className={styles.chipList} aria-label="Concessions waiting for approval">
                {data.chips.map((c) => (
                  <li key={c.id}>
                    <Badge tone="info">{`${c.label} · ${c.requestNo} · ${c.status}`}</Badge>
                  </li>
                ))}
              </ul>
              <span className={styles.small}>Nothing changes until it is approved.</span>
            </div>
          )}
          {data.pending.length > 0 && (
            <div className={styles.stackTight}>
              <ul className={styles.chipList} aria-label="Requests waiting for a decision">
                {data.pending.map((p) => (
                  <li key={p.id}>
                    <Badge tone="info">{`${PENDING_KIND[p.kind]}: ${p.label}${p.requestNo ? ` · ${p.requestNo}` : ''}`}</Badge>
                  </li>
                ))}
              </ul>
              <span className={styles.small}>Nothing changes until it is approved.</span>
            </div>
          )}
          {data.previous.length > 0 && (
            <Card title="Previous year">
              <ItemTable items={data.previous} caption="Previous year dues" />
            </Card>
          )}
          {data.instalments.map((i) => (
            <InstalmentCard key={i.no} i={i} />
          ))}
          {data.charges.length > 0 && (
            <Card title="Other charges">
              <ItemTable items={data.charges} caption="Other charges" />
            </Card>
          )}
          {data.fines.length > 0 && <FinesCard fines={data.fines} canWaive={data.can.waive} onWaive={setWaiving} />}
          {data.instalments.length === 0 && data.previous.length === 0 && !data.warning && data.charges.length === 0 && data.fines.length === 0 && (
            <Alert tone="info">No fees have been billed for this year yet.</Alert>
          )}
        </>
      )}
      {year && <LedgerSection schoolId={schoolId} studentId={data.studentId} onCharge={() => setCharging(true)} onRefund={() => setRefunding('credit')} />}
      {charging && <ChargeDrawer schoolId={schoolId} studentId={data.studentId} onClose={() => setCharging(false)} />}
      {refunding !== null && <RefundDrawer schoolId={schoolId} studentId={data.studentId} {...(refunding ? { sourceKey: refunding } : {})} onClose={() => setRefunding(null)} />}
      {waiving && <WaiveFineModal schoolId={schoolId} fine={waiving} studentName={data.studentName} className={data.className} onClose={() => setWaiving(null)} />}
      {granting && data.year && (
        <GrantDrawer
          schoolId={schoolId}
          student={{ id: data.studentId, name: `${data.studentName} · ${data.className}` }}
          onClose={() => setGranting(false)}
        />
      )}
      {enrolling && <EnrolModal schoolId={schoolId} student={{ id: data.studentId, name: `${data.studentName} · ${data.className}` }} onClose={() => setEnrolling(false)} />}
      {changing && <ChangeOptionModal schoolId={schoolId} row={changing} onClose={() => setChanging(null)} />}
      {stopping && <StopServiceModal schoolId={schoolId} row={stopping} onClose={() => setStopping(null)} />}
      {category && (
        <FeeCategoryDrawer
          schoolId={schoolId}
          studentId={data.studentId}
          onClose={() => setCategory(false)}
        />
      )}
    </div>
  );
}

const PENDING_KIND: Record<StudentFeePlanDto['pending'][number]['kind'], string> = { charge: 'Charge requested', refund: 'Refund', waiver: 'Waiver requested' };

/** Flow 12b, screen 14: late fines charged to this child, with a Waive button that asks for approval. */
function FinesCard({ fines, canWaive, onWaive }: { fines: PlanFineDto[]; canWaive: boolean; onWaive: (f: PlanFineDto) => void }) {
  const action = (f: PlanFineDto) => {
    if (f.waiverRequestNo) return <Badge tone="info">{`Waiver requested ${f.waiverRequestNo}`}</Badge>;
    if (!canWaive) return null;
    const done = f.balance <= 0;
    return (
      <Button size="sm" variant="secondary" disabled={done} title={done ? (f.paid > 0 ? FINE_PAID_TEXT : 'Nothing is left to waive.') : undefined} onClick={() => onWaive(f)} aria-label={`Waive late fine for ${f.period}`}>
        Waive
      </Button>
    );
  };
  return (
    <Card title="Late fines">
      <ul className={styles.planNarrow} aria-label="Late fines">
        {fines.map((f) => (
          <li key={f.id} className={styles.planLine}>
            <span className={styles.planLineName}>{f.period}</span>
            <span className={styles.planLineValue}>{formatPaise(f.amount)}</span>
            <span className={styles.small}>{`Due ${formatDate(f.due)}`}</span>
            <span className={`${styles.small} ${styles.planLineValue}`}>{`Paid ${formatPaise(f.paid)} · Still due ${formatPaise(f.balance)}`}</span>
            {f.concession > 0 && <span className={styles.small}>{`Waived: - ${formatPaise(f.concession)}`}</span>}
            <span className={styles.cardActions} style={{ gridColumn: '1 / -1' }}>
              {action(f)}
            </span>
          </li>
        ))}
      </ul>
      <div className={`${styles.tableScroll} ${styles.planWide}`}>
        <table className={styles.lineTable}>
          <caption className="sr-only">Late fines</caption>
          <thead>
            <tr>
              <th scope="col">Period</th>
              <th scope="col">Due</th>
              <th scope="col" className={styles.right}>
                Fine charged
              </th>
              <th scope="col" className={styles.right}>
                Waived
              </th>
              <th scope="col" className={styles.right}>
                Paid
              </th>
              <th scope="col" className={styles.right}>
                Still due
              </th>
              <th scope="col">
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {fines.map((f) => (
              <tr key={f.id}>
                <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                  {f.period}
                </th>
                <td className={styles.num}>{formatDate(f.due)}</td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(f.amount)}</td>
                <td className={`${styles.right} ${styles.num}`}>{f.concession > 0 ? `- ${formatPaise(f.concession)}` : '-'}</td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(f.paid)}</td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(f.balance)}</td>
                <td>{action(f)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.small} style={{ marginTop: 'var(--space-12)' }}>A fine is charged on compulsory fees only. It is never charged on another fine.</p>
    </Card>
  );
}

function ServicesCard({ data, onEnrol, onChange, onStop }: { data: StudentFeePlanDto; onEnrol: () => void; onChange: (r: EnrolmentRef) => void; onStop: (r: EnrolmentRef) => void }) {
  const ref = (s: PlanServiceDto): EnrolmentRef => ({ id: s.enrolmentId, studentId: data.studentId, studentName: data.studentName, serviceId: s.serviceId, serviceName: s.serviceName, optionId: s.optionId, optionLabel: s.optionLabel, from: s.from, to: s.to });
  return (
    <Card
      title="Services"
      actions={
        data.can.enrolService ? (
          <Button size="sm" variant="secondary" onClick={onEnrol}>
            Enrol in a service
          </Button>
        ) : undefined
      }
    >
      {data.services.length === 0 ? (
        <p className={styles.small}>No service yet. Transport, lunch and hostel appear here once the child is enrolled.</p>
      ) : (
        <ul className={styles.stack} style={{ margin: 0, padding: 0, listStyle: 'none' }} aria-label="Services of this child">
          {data.services.map((s) => (
            <li key={s.enrolmentId} className={styles.itemCard}>
              <div className={styles.itemHead}>
                <span className={styles.cellName}>
                  <strong>{`${s.serviceName}: ${s.optionLabel}`}</strong>
                  <span className={styles.small}>{`${formatPaise(s.fee)}${s.billing === 'monthly' ? ' per month' : ''} · ${s.billing === 'monthly' ? `${monthLabel(s.from)} to ${monthLabel(s.to)}` : `From ${monthLabel(s.from)}`}`}</span>
                </span>
                <Badge tone={s.status === 'Active' ? 'success' : 'neutral'}>{s.status}</Badge>
              </div>
              <span className={styles.small}>{`Billed ${formatPaise(s.amount)} · Paid ${formatPaise(s.paid)} · Balance ${formatPaise(s.balance)}`}</span>
              {s.canAct && (
                <div className={styles.cardActions}>
                  <Button size="sm" variant="secondary" onClick={() => onChange(ref(s))}>
                    Change option
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => onStop(ref(s))}>
                    Stop
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.kpi}>
      <span className={styles.kpiLabel}>{label}</span>
      <span className={styles.kpiValue}>{formatPaise(value)}</span>
    </div>
  );
}

function InstalmentCard({ i }: { i: PlanInstalmentDto }) {
  return (
    <Card>
      <div className={styles.instalment}>
        <div className={styles.instalmentHead}>
          <h3 className={styles.instalmentTitle}>{i.label}</h3>
          <span
            className={styles.small}
          >{`Due ${formatDate(i.due)} · Balance ${formatPaise(i.balance)}`}</span>
        </div>
        <ItemTable items={i.items} caption={`${i.label} fees`} subtotal={i} />
      </div>
    </Card>
  );
}

function ItemTable({
  items,
  caption,
  subtotal,
}: {
  items: PlanItemDto[];
  caption: string;
  subtotal?: PlanInstalmentDto;
}) {
  return (
    <>
      <ul className={styles.planNarrow} aria-label={caption}>
        {items.map((it) => (
          <li key={it.id} className={styles.planLine}>
            <span className={styles.planLineName}>{it.headName}</span>
            <span className={styles.planLineValue}>{formatPaise(it.amount)}</span>
            <span className={styles.small}>{`Due ${formatDate(it.due)}`}</span>
            <span
              className={`${styles.small} ${styles.planLineValue}`}
            >{`Paid ${formatPaise(it.paid)} · Balance ${formatPaise(it.balance)}`}</span>
            {it.concessionLabels.length > 0 && (
              <span
                className={styles.small}
              >{`${it.concessionLabels.join(', ')}: - ${formatPaise(it.concession)}`}</span>
            )}
          </li>
        ))}
        {subtotal && (
          <li className={styles.planLine}>
            <span className={styles.planLineName}>Subtotal</span>
            <span className={styles.planLineValue}>{formatPaise(subtotal.amount)}</span>
            <span className={styles.small}>
              {subtotal.concession > 0
                ? `Concession - ${formatPaise(subtotal.concession)}`
                : 'No concession'}
            </span>
            <span
              className={`${styles.small} ${styles.planLineValue}`}
            >{`Paid ${formatPaise(subtotal.paid)} · Balance ${formatPaise(subtotal.balance)}`}</span>
          </li>
        )}
      </ul>
      <div className={`${styles.tableScroll} ${styles.planWide}`}>
        <table className={styles.lineTable}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Fee head</th>
              <th scope="col" className={styles.right}>
                Amount
              </th>
              <th scope="col">Concession</th>
              <th scope="col" className={styles.right}>
                Paid
              </th>
              <th scope="col" className={styles.right}>
                Balance
              </th>
              <th scope="col">Due</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id}>
                <th
                  scope="row"
                  style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}
                >
                  {it.headName}
                </th>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(it.amount)}</td>
                <td>
                  {it.concessionLabels.length === 0 ? (
                    '-'
                  ) : (
                    <span className={styles.stackTight}>
                      {it.concessionLabels.map((l) => (
                        <span key={l}>{l}</span>
                      ))}
                      <span className={styles.small}>{`- ${formatPaise(it.concession)}`}</span>
                    </span>
                  )}
                </td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(it.paid)}</td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(it.balance)}</td>
                <td className={styles.num}>{formatDate(it.due)}</td>
              </tr>
            ))}
          </tbody>
          {subtotal && (
            <tfoot>
              <tr>
                <th scope="row" style={{ textAlign: 'left' }}>
                  Subtotal
                </th>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(subtotal.amount)}</td>
                <td className={styles.num}>
                  {subtotal.concession > 0 ? `- ${formatPaise(subtotal.concession)}` : '-'}
                </td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(subtotal.paid)}</td>
                <td className={`${styles.right} ${styles.num}`}>{formatPaise(subtotal.balance)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  );
}
