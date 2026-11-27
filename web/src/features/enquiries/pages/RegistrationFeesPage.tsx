import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { FeeRowDto, FeeStatus } from '@/api/dto/enquiries';
import { useGetRegistrationFeesQuery } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, PageHeader, type BadgeTone, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDateTime, formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { CancelDecisionModal, CancelRequestModal } from '../parts/FeeModals';
import styles from '../enquiries.module.css';

const STATUS_LABELS: Record<FeeStatus, string> = { received: 'Received', cancel_requested: 'Cancellation asked', cancelled: 'Cancelled' };
const STATUS_TONES: Record<FeeStatus, BadgeTone> = { received: 'success', cancel_requested: 'warning', cancelled: 'neutral' };

const counterText = (c: { amount: number; count: number }) => `${c.count} ${c.count === 1 ? 'receipt' : 'receipts'}`;

/** Flow 10, screen 8: every registration fee with receipt, mode and reference. Receipts are never edited or deleted. */
export function RegistrationFeesPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Registration fees');
  const { data, isLoading, isFetching, error, refetch } = useGetRegistrationFeesQuery(schoolId);
  const [request, setRequest] = useState<FeeRowDto | null>(null);
  const [decide, setDecide] = useState<FeeRowDto | null>(null);
  const base = `/schools/${schoolId}/admissions`;

  const action = (r: FeeRowDto) => {
    if (r.status === 'cancelled') return null;
    if (r.status === 'cancel_requested') {
      return r.canDecide ? (
        <Button variant="secondary" onClick={() => setDecide(r)}>
          Review request
        </Button>
      ) : (
        <span className={styles.docMeta}>{r.decideReason ?? 'Waiting for approval'}</span>
      );
    }
    return r.canRequest ? (
      <Button variant="secondary" onClick={() => setRequest(r)}>
        Request cancellation
      </Button>
    ) : (
      <Button variant="secondary" disabled title={data?.requestReason ?? data?.readOnlyReason ?? 'Your role cannot request a cancellation.'}>
        Request cancellation
      </Button>
    );
  };

  const columns: Column<FeeRowDto>[] = [
    {
      key: 'app',
      header: 'Application',
      cell: (r) => (
        <Link to={`${base}/applications/${r.applicationId}`}>
          <strong>{r.applicationNumber}</strong>
        </Link>
      ),
    },
    {
      key: 'child',
      header: 'Child',
      cell: (r) => (
        <span className={styles.docName}>
          <span>{r.childName}</span>
          <span className={styles.docMeta}>{r.classLabel}</span>
        </span>
      ),
    },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => formatINR(r.amount) },
    { key: 'mode', header: 'Mode', cell: (r) => r.mode },
    { key: 'ref', header: 'Reference', cell: (r) => r.reference || '-' },
    { key: 'by', header: 'Collected by', cell: (r) => r.collectedBy },
    { key: 'at', header: 'Time', cell: (r) => formatDateTime(r.at) },
    { key: 'receipt', header: 'Receipt', cell: (r) => r.receiptNo },
    { key: 'status', header: 'Status', cell: (r) => <Badge tone={STATUS_TONES[r.status]}>{STATUS_LABELS[r.status]}</Badge> },
    { key: 'action', header: 'Action', align: 'right', cell: (r) => <span className={styles.rowActions}>{action(r)}</span> },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Registration fees"
        subtitle={data ? `${data.schoolName}${data.year ? ` · ${data.year.name}` : ''}` : undefined}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Registration fees' }] : undefined}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            <Alert tone="info">Receipts are never deleted. A cancellation needs approval.</Alert>
            {data.can.approveCancel && data.pendingCancellations > 0 && (
              <Alert tone="warning">
                {data.pendingCancellations} {data.pendingCancellations === 1 ? 'cancellation is' : 'cancellations are'} waiting for your decision.
              </Alert>
            )}

            <div className={styles.statGrid}>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{formatINR(data.counters.today.amount)}</span>
                <span className={styles.statLabel}>Today</span>
                <span className={styles.docMeta}>{counterText(data.counters.today)}</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{formatINR(data.counters.season.amount)}</span>
                <span className={styles.statLabel}>This season</span>
                <span className={styles.docMeta}>{counterText(data.counters.season)}</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{formatINR(data.counters.cash.amount)}</span>
                <span className={styles.statLabel}>Cash</span>
                <span className={styles.docMeta}>{counterText(data.counters.cash)}</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{formatINR(data.counters.upiCard.amount)}</span>
                <span className={styles.statLabel}>UPI and card</span>
                <span className={styles.docMeta}>{counterText(data.counters.upiCard)}</span>
              </div>
            </div>

            <div className={styles.stack} aria-busy={isFetching}>
              {data.rows.length === 0 ? (
                <Card>
                  <EmptyState icon={Receipt} title="No registration fees yet.">
                    Fees appear here when the desk registers a child and collects the fee. RTE children pay no fee, so they are not listed.
                  </EmptyState>
                </Card>
              ) : (
                <>
                  <div className={styles.wideTableOnly}>
                    <DataTable caption="Registration fee receipts" columns={columns} rows={data.rows} rowKey={(r) => r.applicationId} />
                  </div>
                  <div className={styles.wideCardsOnly}>
                    {data.rows.map((r) => (
                      <div key={r.applicationId} className={styles.itemCard}>
                        <div className={styles.itemHead}>
                          <span className={styles.docName}>
                            <strong>{r.childName}</strong>
                            <span className={styles.docMeta}>
                              <Link to={`${base}/applications/${r.applicationId}`}>{r.applicationNumber}</Link> · {r.classLabel}
                            </span>
                          </span>
                          <Badge tone={STATUS_TONES[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                        </div>
                        <strong>{formatINR(r.amount)}</strong>
                        <span className={styles.docMeta}>
                          {r.mode}
                          {r.reference ? ` · ${r.reference}` : ''} · {r.receiptNo}
                        </span>
                        <span className={styles.docMeta}>
                          {r.collectedBy} · {formatDateTime(r.at)}
                        </span>
                        {action(r)}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </QueryState>
      {request && <CancelRequestModal schoolId={schoolId} row={request} onClose={() => setRequest(null)} />}
      {decide && <CancelDecisionModal schoolId={schoolId} row={decide} onClose={() => setDecide(null)} />}
    </div>
  );
}
