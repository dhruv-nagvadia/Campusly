import { BadgeCheck } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ConcessionRowDto, ConcessionRuleDto, ConcessionsDto } from '@/api/dto/fees';
import { useChangeConcessionRuleMutation, useGetConcessionFormQuery, useGetConcessionsQuery } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Checkbox, DataTable, EmptyState, Modal, PageHeader, Select, Switch, Tabs, TextField, useToast, type BadgeTone, type Column } from '@/components/ui';
import { APPROVER_LABELS } from '@/domain/approvals';
import type { ConcessionStatus } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { serverFields } from '../../students/forms';
import { EndConcessionModal } from '../parts/EndConcessionModal';
import { GrantDrawer } from '../parts/GrantDrawer';
import styles from '../fees.module.css';

type Tab = 'rules' | 'granted';
const STATUS_TONE: Record<ConcessionStatus, BadgeTone> = { Pending: 'info', Approved: 'success', Rejected: 'danger', Ended: 'neutral' };
const RTE_NOTE = 'RTE fees are claimed from the State under Section 12(2) of the RTE Act.';
const SET_BY_TRUST = 'Set by the Trust';

/** Flow 11, screen 16: the discount policy and what has been given, by rule and by hand, with the cost. */
export function ConcessionsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Concessions');
  const [classKey, setClassKey] = useState('');
  const { data, isLoading, error, refetch } = useGetConcessionsQuery({ schoolId, classKey });
  const [tab, setTab] = useState<Tab>('rules');
  const [granting, setGranting] = useState(false);
  const [ending, setEnding] = useState<string | null>(null);
  const [staffLeftOnly, setStaffLeftOnly] = useState(false);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Concessions"
        subtitle={data ? `${data.schoolName} · Rules are set for the whole Trust` : undefined}
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Fee structures', to: '/trust/fees' }, { label: 'Concessions' }] : undefined}
        actions={
          data?.can.grant && (
            <div className={styles.pageActions}>
              <Button onClick={() => setGranting(true)}>Grant a concession</Button>
            </div>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.staffLeft > 0 && data.can.end && (
              <Alert
                tone="warning"
                action={
                  <Button size="sm" variant="secondary" onClick={() => { setTab('granted'); setStaffLeftOnly(true); }}>
                    Review them
                  </Button>
                }
              >
                {`${data.staffLeft} ${data.staffLeft === 1 ? 'child has' : 'children have'} a staff ward concession and their parent no longer works here. Review them.`}
              </Alert>
            )}
            <div className={styles.toolbarRow} style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-16)', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div className={styles.tabsWrap}>
                <Tabs
                  label="Concessions"
                  items={[
                    { id: 'rules', label: 'Rules', count: data.rules.length },
                    { id: 'granted', label: 'Granted by hand', count: data.granted.length },
                  ]}
                  value={tab}
                  onChange={(id) => setTab(id as Tab)}
                />
              </div>
              <div style={{ minWidth: 200 }}>
                <Select label="Class" hideLabel value={classKey} onChange={(e) => setClassKey(e.target.value)} options={[{ value: '', label: 'All classes' }, ...data.classes.map((c) => ({ value: c.key, label: c.label }))]} />
              </div>
            </div>
            {tab === 'rules' ? <RulesTab data={data} schoolId={schoolId} /> : <GrantedTab data={data} staffLeftOnly={staffLeftOnly} onClearStaffLeft={() => setStaffLeftOnly(false)} onEnd={setEnding} onGrant={() => setGranting(true)} schoolId={schoolId} />}
          </>
        )}
      </QueryState>
      {granting && <GrantDrawer schoolId={schoolId} onClose={() => setGranting(false)} />}
      {ending && <EndConcessionModal schoolId={schoolId} concessionId={ending} onClose={() => setEnding(null)} />}
    </div>
  );
}

/* ---------- rules ---------- */

function RulesTab({ data, schoolId }: { data: ConcessionsDto; schoolId: string }) {
  const toast = useToast();
  const [change, { isLoading }] = useChangeConcessionRuleMutation();
  const [editing, setEditing] = useState<ConcessionRuleDto | null>(null);
  const locked = !data.can.editRules;

  const flip = async (r: ConcessionRuleDto) => {
    try {
      const res = await change({ id: r.id, body: { enabled: !r.enabled } }).unwrap();
      toast(`Sent to the ${APPROVER_LABELS[res.role]} (${res.requestNo}). The rule changes when another Trustee approves.`);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {locked && <Alert tone="info">{data.ruleReason ?? SET_BY_TRUST}.</Alert>}
      <div className={styles.stack}>
        {data.rules.map((r) => (
          <Card key={r.id}>
            <div className={styles.stack}>
              <div className={styles.itemHead}>
                <div className={styles.stackTight}>
                  <h2 className={styles.structTitle}>{r.label}</h2>
                  <span className={styles.muted}>{r.how}</span>
                </div>
                <Badge tone={r.automatic ? 'accent' : 'info'}>{r.automatic ? 'Automatic' : 'With approval'}</Badge>
              </div>
              <dl className={styles.totals} style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                <div>
                  <dt>{r.automatic ? 'Percent' : 'Amount'}</dt>
                  <dd>{r.percent !== null ? `${r.percent}%` : 'By request'}</dd>
                </div>
                <div>
                  <dt>Students</dt>
                  <dd>{r.students}</dd>
                </div>
                <div>
                  <dt>Value this year</dt>
                  <dd>{formatPaise(r.value)}</dd>
                </div>
              </dl>
              {r.headNames.length > 0 && <span className={styles.small}>{`Applies to ${r.headNames.join(', ')}`}</span>}
              {r.type === 'RTE 12(1)(c)' && <span className={styles.small}>{RTE_NOTE}</span>}
              {r.pending && (
                <Alert tone="info">
                  A change waits for another Trustee: <Link to={`/trust/approvals?request=${r.pending.no}`}>{r.pending.no}</Link>
                </Alert>
              )}
              <div className={styles.inline} style={{ justifyContent: 'space-between' }}>
                <Switch label={r.enabled ? 'On' : 'Off'} checked={r.enabled} disabled={locked || isLoading || !!r.pending} title={locked ? SET_BY_TRUST : undefined} onChange={() => void flip(r)} />
                <Button size="sm" variant="secondary" disabled={locked || !!r.pending} title={locked ? SET_BY_TRUST : undefined} onClick={() => setEditing(r)}>
                  Change rule
                </Button>
              </div>
              {locked && <span className={styles.small}>{SET_BY_TRUST}</span>}
            </div>
          </Card>
        ))}
      </div>
      {editing && <RuleModal schoolId={schoolId} rule={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RuleModal({ schoolId, rule, onClose }: { schoolId: string; rule: ConcessionRuleDto; onClose: () => void }) {
  const toast = useToast();
  const form = useGetConcessionFormQuery(schoolId);
  const [change, { isLoading }] = useChangeConcessionRuleMutation();
  const [percent, setPercent] = useState(rule.percent !== null ? String(rule.percent) : '');
  const [heads, setHeads] = useState<string[]>(rule.headIds);
  const [error, setError] = useState<string | null>(null);
  const [percentError, setPercentError] = useState<string | undefined>();

  const submit = async () => {
    setError(null);
    const n = Number(percent);
    if (rule.percent !== null && !(percent !== '' && n >= 0 && n <= 100)) return setPercentError('Enter a percent from 0 to 100.');
    setPercentError(undefined);
    try {
      const body = { ...(rule.percent !== null ? { percent: n } : {}), headIds: heads };
      const r = await change({ id: rule.id, body }).unwrap();
      toast(`Sent to the ${APPROVER_LABELS[r.role]} (${r.requestNo}). The rule changes when another Trustee approves.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.headIds) setError(fields.headIds);
      else setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Change ${rule.label}`}
      description="The change goes to another Trustee and applies from the next unpaid instalment. Paid instalments and receipts never change."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send for approval
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {rule.percent !== null && <TextField label="Percent" inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value.replace(/[^\d.]/g, ''))} error={percentError} suffixNode={<span style={{ paddingRight: 'var(--space-12)' }}>%</span>} />}
        <fieldset className={styles.checkRow} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className={styles.sectionTitle}>Fee heads</legend>
          {(form.data?.heads ?? []).map((h) => (
            <Checkbox key={h.id} label={h.name} checked={heads.includes(h.id)} onChange={(e) => setHeads(e.target.checked ? [...heads, h.id] : heads.filter((x) => x !== h.id))} />
          ))}
        </fieldset>
      </div>
    </Modal>
  );
}

/* ---------- granted by hand ---------- */

function GrantedTab({ data, schoolId, staffLeftOnly, onClearStaffLeft, onEnd, onGrant }: { data: ConcessionsDto; schoolId: string; staffLeftOnly: boolean; onClearStaffLeft: () => void; onEnd: (id: string) => void; onGrant: () => void }) {
  const [status, setStatus] = useState('');
  const rows = data.granted.filter((r) => (!status || r.status === status) && (!staffLeftOnly || r.staffLeft));
  const endButton = (r: ConcessionRowDto) =>
    r.canEnd ? (
      <Button size="sm" variant="secondary" disabled={!data.can.end} onClick={() => onEnd(r.id)}>
        End concession
      </Button>
    ) : null;
  const columns: Column<ConcessionRowDto>[] = [
    { key: 'student', header: 'Student', cell: (r) => <span className={styles.cellName}><Link to={`/schools/${schoolId}/students/${r.studentId}?tab=fees`}>{r.studentName}</Link><span className={styles.small}>{r.className}</span></span> },
    { key: 'type', header: 'Concession', cell: (r) => <span className={styles.cellName}><strong>{r.type}</strong><span className={styles.small}>{r.valueLabel}{r.staffLeft ? ' · parent left' : ''}</span></span> },
    { key: 'value', header: 'Value for the year', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.value)}</span> },
    { key: 'source', header: 'Funded from', cell: (r) => r.source },
    { key: 'reason', header: 'Reason', cell: (r) => <span className={styles.small}>{r.reason}</span> },
    { key: 'by', header: 'Raised by', cell: (r) => r.raisedBy },
    { key: 'status', header: 'Status', cell: (r) => <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge> },
    { key: 'req', header: 'Request', cell: (r) => r.requestNo },
    { key: 'act', header: 'Action', align: 'right', cell: endButton },
  ];
  return (
    <div className={styles.stack}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-12)', alignItems: 'center' }}>
        <div style={{ minWidth: 200 }}>
          <Select label="Status" hideLabel value={status} onChange={(e) => setStatus(e.target.value)} options={[{ value: '', label: 'All statuses' }, ...(['Pending', 'Approved', 'Rejected', 'Ended'] as const).map((s) => ({ value: s, label: s }))]} />
        </div>
        {staffLeftOnly && (
          <Button size="sm" variant="ghost" onClick={onClearStaffLeft}>
            Showing parent-left staff wards. Show all
          </Button>
        )}
      </div>
      <Card padded={false}>
        {rows.length === 0 ? (
          <EmptyState icon={BadgeCheck} title="No concession granted by hand yet" actions={data.can.grant ? <Button onClick={onGrant}>Grant a concession</Button> : undefined}>
            Staff ward, merit and hardship concessions appear here once a Principal or Trustee approves them.
          </EmptyState>
        ) : (
          <>
            <div className={styles.wideTableOnly}>
              <DataTable caption="Concessions granted by hand" columns={columns} rows={rows} rowKey={(r) => r.id} />
            </div>
            <div className={styles.wideCardsOnly}>
              {rows.map((r) => (
                <div key={r.id} className={styles.itemCard}>
                  <div className={styles.itemHead}>
                    <span className={styles.cellName}>
                      <Link to={`/schools/${schoolId}/students/${r.studentId}?tab=fees`}>{r.studentName}</Link>
                      <span className={styles.small}>{`${r.className} · ${r.type} ${r.valueLabel}`}</span>
                    </span>
                    <Badge tone={STATUS_TONE[r.status]}>{r.status}</Badge>
                  </div>
                  <span className={styles.small}>{`${formatPaise(r.value)} for the year · ${r.source} · ${r.requestNo}`}</span>
                  <span className={styles.small}>{r.reason}</span>
                  {endButton(r) && <div className={styles.cardActions}>{endButton(r)}</div>}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
