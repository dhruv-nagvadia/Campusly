import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { AllowanceDto, AllowanceRowDto } from '@/api/dto/substitutions';
import { useGetProxyAllowanceQuery, useSendProxyAllowanceMutation } from '@/api/endpoints/substitutions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, Modal, Select, useToast, type BadgeTone, type Column } from '@/components/ui';
import { monthLabel, monthOf, prevMonth } from '@/domain/staffAttendance';
import { formatPaise } from '@/lib/format';
import { istDay } from '../../fees/parts/today';
import styles from '../log.module.css';

const MONTH_RE = /^\d{4}-\d{2}$/;
const MONTHS_SHOWN = 12;
const STATUS_TEXT: Record<AllowanceDto['status'], string> = { 'Not sent': 'Not sent', Draft: 'Not sent', Pending: 'Waiting for approval', Approved: 'Approved', Rejected: 'Rejected' };
const STATUS_TONE: Record<AllowanceDto['status'], BadgeTone> = { 'Not sent': 'neutral', Draft: 'neutral', Pending: 'info', Approved: 'success', Rejected: 'danger' };
const NO_SEND = 'Only the Principal, the Vice Principal, the Administrative Officer and the HR Executive send the allowance for approval.';

/** Plain words for the two ways a send is refused (the server reason follows). */
function sendProblem(e: unknown): string {
  const code = errorCode(e);
  if (code === 'MONTH_OPEN') return 'This month is not over yet. Send it after its last day.';
  if (code === 'NOT_SENDABLE') return `Nothing can be sent for this month. ${errorMessage(e)}`;
  return errorMessage(e);
}

/** Flow 13e, screen E9, tab 3: the proxy allowance of a month, per teacher, and sending it for approval. */
export function ProxyAllowanceTab({ schoolId }: { schoolId: string }) {
  const [params, setParams] = useSearchParams();
  const thisMonth = monthOf(istDay());
  const asked = params.get('month') ?? '';
  const month = MONTH_RE.test(asked) && asked <= thisMonth ? asked : thisMonth;
  const { data, isLoading, isFetching, error, refetch } = useGetProxyAllowanceQuery({ schoolId, month });

  const months: string[] = [];
  for (let m = thisMonth; months.length < MONTHS_SHOWN; m = prevMonth(m)) months.push(m);
  if (!months.includes(month)) months.push(month);

  const setMonth = (value: string) =>
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        if (value === thisMonth) q.delete('month');
        else q.set('month', value);
        return q;
      },
      { replace: true },
    );

  return (
    <div className={styles.panel}>
      <div className={styles.filters}>
        <Select label="Month" value={month} onChange={(e) => setMonth(e.target.value)} options={months.map((m) => ({ value: m, label: monthLabel(m) }))} />
      </div>
      <div aria-busy={isFetching || undefined}>
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
          {data && <AllowanceView schoolId={schoolId} data={data} />}
        </QueryState>
      </div>
    </div>
  );
}

function AllowanceView({ schoolId, data }: { schoolId: string; data: AllowanceDto }) {
  const toast = useToast();
  const [send, { isLoading: sending }] = useSendProxyAllowanceMutation();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (data.mode === 'none') {
    return (
      <Card>
        <EmptyState icon={Wallet} title="The proxy allowance is off">
          <span>Proxies are counted but not paid. The Principal can switch the allowance on in </span>
          <Link className={styles.link} to={`/schools/${schoolId}/substitutions/rules`}>
            Proxy rules
          </Link>
          <span>. The counts are in the other tabs.</span>
        </EmptyState>
      </Card>
    );
  }

  const columns: Column<AllowanceRowDto>[] = [
    {
      key: 'who',
      header: 'Teacher',
      cell: (r) => (
        <span className={styles.cell}>
          <strong>{r.name}</strong>
          <span className={styles.small}>{r.code}</span>
        </span>
      ),
    },
    { key: 'periods', header: 'Proxy periods', align: 'right', cell: (r) => <span className={styles.num}>{r.periods}</span> },
    { key: 'free', header: 'Free', align: 'right', cell: (r) => <span className={styles.num}>{r.free}</span> },
    { key: 'paid', header: 'Paid periods', align: 'right', cell: (r) => <span className={styles.num}>{r.paid}</span> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={styles.num}>{formatPaise(r.amountPaise)}</span> },
  ];

  const can = data.can.sendAllowance;
  const status = STATUS_TEXT[data.status];
  const caption = `Proxy allowance for ${data.monthText}`;
  const teachers = data.rows.filter((r) => r.paid > 0).length;
  const sendLabel = data.status === 'Rejected' ? 'Send again for approval' : 'Send for approval';

  const close = () => {
    setConfirming(false);
    setProblem(null);
  };
  const runSend = async () => {
    setProblem(null);
    try {
      const res = await send({ schoolId, month: data.month }).unwrap();
      toast(res.message);
      close();
    } catch (e) {
      setProblem(sendProblem(e));
    }
  };

  return (
    <>
      <p className={styles.muted}>{`Rate Rs ${data.rate} for each proxy period after the first ${data.free} free ${data.free === 1 ? 'one' : 'ones'} in a month. Only periods taken by a teacher count.`}</p>

      <div className={styles.statusBox}>
        <div className={styles.statusLine}>
          <span>{`${data.monthText}:`}</span>
          <Badge tone={STATUS_TONE[data.status]}>{status}</Badge>
          {data.requestNo && <span>{`Request ${data.requestNo}`}</span>}
          {data.requestNo && can && (
            <Link className={styles.link} to={`/schools/${schoolId}/approvals/mine`}>
              Open My requests
              <span className="sr-only">{` for ${data.requestNo}`}</span>
            </Link>
          )}
        </div>
        {can ? (
          <div className={styles.stack}>
            <div className={styles.buttons}>
              <Button disabled={!!data.blocked} onClick={() => setConfirming(true)}>
                {sendLabel}
                <span className="sr-only">{`, ${data.monthText}`}</span>
              </Button>
            </div>
            {data.blocked && <p className={styles.small}>{data.blocked}</p>}
          </div>
        ) : (
          <p className={styles.small}>{data.can.readOnlyReason ? `${data.can.readOnlyReason} ${NO_SEND}` : NO_SEND}</p>
        )}
      </div>

      {data.rows.length === 0 ? (
        <Card>
          <EmptyState title="No proxy periods in this month." />
        </Card>
      ) : (
        <Card padded={false} title={`Proxy allowance, ${data.monthText}`}>
          <div className={styles.switcher}>
            <div className={styles.tableWide}>
              <DataTable caption={caption} columns={columns} rows={data.rows} rowKey={(r) => r.staffId} />
            </div>
            <ul className={styles.cards} aria-label={caption}>
              {data.rows.map((r) => (
                <li key={r.staffId} className={styles.card}>
                  <span className={styles.cell}>
                    <strong>{r.name}</strong>
                    <span className={styles.small}>{r.code}</span>
                  </span>
                  <ul className={styles.facts}>
                    <li className={styles.fact}>
                      <span className={styles.small}>Proxy periods</span>
                      <span className={styles.factValue}>{r.periods}</span>
                    </li>
                    <li className={styles.fact}>
                      <span className={styles.small}>Free</span>
                      <span className={styles.factValue}>{r.free}</span>
                    </li>
                    <li className={styles.fact}>
                      <span className={styles.small}>Paid periods</span>
                      <span className={styles.factValue}>{r.paid}</span>
                    </li>
                    <li className={styles.fact}>
                      <span className={styles.small}>Amount</span>
                      <span className={styles.factValue}>{formatPaise(r.amountPaise)}</span>
                    </li>
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <div className={styles.total}>
            <span>Total</span>
            <span className={styles.num}>{formatPaise(data.totalPaise)}</span>
          </div>
        </Card>
      )}

      <Modal
        open={confirming}
        onClose={() => !sending && close()}
        locked={sending}
        title={`Send the allowance for ${data.monthText}?`}
        description={`${teachers} ${teachers === 1 ? 'teacher' : 'teachers'}, ${formatPaise(data.totalPaise)}. The Principal decides. Payroll reads it once it is approved.`}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" disabled={sending} onClick={close}>
              Not now
            </Button>
            <Button loading={sending} onClick={() => void runSend()}>
              Send for approval
            </Button>
          </div>
        }
      >
        {problem && <Alert tone="danger">{problem}</Alert>}
      </Modal>
    </>
  );
}
