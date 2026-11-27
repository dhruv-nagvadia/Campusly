import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { StructureDetailDto } from '@/api/dto/fees';
import { errorMessage } from '@/api/dto/common';
import { useGetStructureQuery, useSubmitStructureMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, KeyValueList, PageHeader, Stepper, useToast } from '@/components/ui';
import { DecisionModals, type Decision } from '@/features/approvals/parts/DecisionModals';
import { formatDate, formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { FrcBadge, StructureStatusBadge } from '../parts/StructureBits';
import styles from '../fees.module.css';

const STEPS = ['Draft', 'Principal review', 'Trustee approval', 'Approved'];
const stepIndex = (s: StructureDetailDto['status']): number => (s === 'Draft' || s === 'Returned' ? 0 : s === 'Principal review' ? 1 : s === 'Trustee approval' ? 2 : 3);

/** Flow 11, screen 12: one structure with its approval steps and history, and each person's step. */
export function StructureDetailPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const { structureId = '' } = useParams();
  useDocumentTitle('Fee structure');
  const { data, isLoading, error, refetch } = useGetStructureQuery({ schoolId, structureId });
  const notFound = !!error && typeof error === 'object' && 'status' in error && error.status === 404;
  return (
    <div className={styles.page}>
      <PageHeader
        title={data?.name ?? 'Fee structure'}
        subtitle={data ? `${data.yearName} · ${data.classes.map((c) => c.label).join(', ')}` : undefined}
        breadcrumb={[...(isTrust ? [{ label: 'Trust' }] : []), { label: 'Fee structures', to: `/schools/${schoolId}/fees/structures` }, { label: data?.name ?? 'Structure' }]}
      />
      {notFound ? (
        <Alert tone="info" title="Not found">
          This fee structure was not found. It may belong to another school.
        </Alert>
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
          {data && <Detail data={data} schoolId={schoolId} />}
        </QueryState>
      )}
    </div>
  );
}

function Detail({ data, schoolId }: { data: StructureDetailDto; schoolId: string }) {
  const toast = useToast();
  const [submit, { isLoading: submitting }] = useSubmitStructureMutation();
  const [decision, setDecision] = useState<Decision | null>(null);
  const send = async () => {
    try {
      const r = await submit({ schoolId, structureId: data.id }).unwrap();
      toast(r.role === 'principal' ? 'Sent to the Principal for review' : 'Sent to the Trustee for approval');
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  const base = `/schools/${schoolId}/fees/structures/${data.id}`;
  const req = data.request;
  const row = req
    ? { id: req.id, no: req.no, action: 'fee_structure', title: `${data.name} · ${data.yearName}`, amount: 0, makerName: data.preparedBy, approverRole: req.role, can: { decide: true, needsOtp: req.needsOtp, withdraw: false, reply: false } }
    : null;
  const review = data.status === 'Principal review';
  const cols = [...(data.categories.includes('boarder') ? (['boarder'] as const) : []), ...(data.categories.includes('staff_ward') ? (['staff_ward'] as const) : [])];
  return (
    <div className={styles.stack}>
      <div className={styles.inline}>
        <StructureStatusBadge status={data.status} />
        {data.locked && <Badge tone="neutral">Locked</Badge>}
        <span className={styles.small}>{`Version ${data.version}`}</span>
      </div>
      {data.banner && <Alert tone="info">{data.banner}</Alert>}
      {data.status === 'Returned' && data.returnNote && (
        <Alert tone="warning" title="Returned">
          {data.returnNote}
        </Alert>
      )}
      {data.status === 'Superseded' && <Alert tone="info">Superseded by a newer version. Open the latest version from the list below.</Alert>}
      <Card>
        <Stepper steps={STEPS} current={stepIndex(data.status)} />
      </Card>

      <div className={styles.pageActions} style={{ justifyContent: 'flex-start' }}>
        {data.can.edit && (
          <ButtonLink variant="secondary" to={`${base}/edit`}>
            Edit
          </ButtonLink>
        )}
        {data.can.submit && (
          <Button loading={submitting} disabled={!!data.submitReason} title={data.submitReason ?? undefined} onClick={() => void send()}>
            Submit for review
          </Button>
        )}
        {req && row && req.canDecide && (
          <>
            <Button onClick={() => setDecision({ kind: 'approve', row })}>{review ? 'Send to Trustee' : req.needsOtp ? 'Approve & lock with OTP' : 'Approve & lock'}</Button>
            <Button variant="dangerSoft" onClick={() => setDecision({ kind: 'reject', row })}>
              {review ? 'Return' : 'Reject'}
            </Button>
          </>
        )}
        {data.can.revise && (
          <ButtonLink variant="secondary" to={`${base}/revision`}>
            Create revision
          </ButtonLink>
        )}
      </div>
      {data.can.submit && data.submitReason && <p className={styles.small}>{data.submitReason}</p>}
      {req && !req.canDecide && req.reason && <Alert tone="info">{`${req.no}: ${req.reason}`}</Alert>}
      {req && (
        <p className={styles.small}>
          Request {req.no} waits for the {req.role === 'principal' ? 'Principal' : 'Trustee'}. <Link to={`/schools/${schoolId}/approvals?request=${req.no}`}>Open request</Link>
        </p>
      )}

      <Card title="Fee heads and amounts" padded={false}>
        <div className={styles.tableScroll}>
          <table className={styles.lineTable}>
            <caption className="sr-only">Amounts by fee head</caption>
            <thead>
              <tr>
                <th scope="col">Fee head</th>
                <th scope="col" className={styles.right}>
                  Base
                </th>
                {cols.map((c) => (
                  <th key={c} scope="col" className={styles.right}>
                    {c === 'boarder' ? 'Boarder' : 'Staff ward'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.headId}>
                  <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                    <span className={styles.cellName}>
                      <strong>{r.name}</strong>
                      <span className={styles.small}>{r.type === 'One-time' ? 'One-time · new students only' : r.billing}</span>
                    </span>
                  </th>
                  <td className={`${styles.right} ${styles.num}`}>{formatPaise(r.base)}</td>
                  {cols.map((c) => (
                    <td key={c} className={`${styles.right} ${styles.num}`}>
                      {(c === 'boarder' ? r.boarder : r.staffWard) === null ? 'Base' : formatPaise((c === 'boarder' ? r.boarder : r.staffWard) as number)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className={styles.pair}>
        <Card title="Totals">
          <dl className={styles.totals}>
            <div>
              <dt>Annual fee (compulsory)</dt>
              <dd>{formatPaise(data.compulsory)}</dd>
            </div>
            <div>
              <dt>One-time (new students only)</dt>
              <dd>{formatPaise(data.oneTime)}</dd>
            </div>
          </dl>
        </Card>
        <Card title="FRC">
          <div className={styles.stack}>
            <FrcBadge frc={data.frc} />
            {data.frc.applies && <KeyValueList items={[{ label: 'FRC-approved fee', value: data.frc.amount !== null ? formatPaise(data.frc.amount) : '' }, { label: 'FRC order reference', value: data.frc.order ?? '' }]} />}
          </div>
        </Card>
      </div>

      <Card title="Instalments" padded={false}>
        <div className={styles.tableScroll}>
          <table className={styles.lineTable}>
            <caption className="sr-only">Instalments and the amount per head</caption>
            <thead>
              <tr>
                <th scope="col">Fee head</th>
                {data.instalments.map((i) => (
                  <th key={i.no} scope="col" className={styles.right}>
                    <span className={styles.cellName}>
                      {i.label}
                      <span className={styles.small}>{`Due ${formatDate(i.due)}`}</span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.headId}>
                  <th scope="row" style={{ textAlign: 'left', fontWeight: 'var(--font-weight-regular)' }}>
                    {r.name}
                  </th>
                  {r.split.map((p, i) => (
                    <td key={i} className={`${styles.right} ${styles.num}`}>
                      {p > 0 ? formatPaise(p) : '-'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {data.status === 'Approved' && data.billing !== null && (
        <Card title="Billing">
          <div className={styles.stack}>
            <p style={{ margin: 0 }}>{`Billing ${data.billing} students`}</p>
            {data.billingClasses.length > 0 && <p className={styles.small}>{data.billingClasses.join(', ')}</p>}
          </div>
        </Card>
      )}

      {data.versions.length > 1 && (
        <Card title="Versions">
          <ul className={styles.stackTight} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {data.versions.map((v) => (
              <li key={v.id} className={styles.inline}>
                {v.id === data.id ? <strong>{`Version ${v.version}`}</strong> : <Link to={`/schools/${schoolId}/fees/structures/${v.id}`}>{`Version ${v.version}`}</Link>}
                <StructureStatusBadge status={v.status} />
                <span className={styles.small}>{formatDate(v.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="History" id="history">
        <ol className={styles.stackTight} style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {data.history.map((e, i) => (
            <li key={i} className={styles.stackTight}>
              <strong>{e.text}</strong>
              <span className={styles.small}>
                {e.by}, {formatDateTime(e.at)}
              </span>
            </li>
          ))}
        </ol>
      </Card>
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
    </div>
  );
}
