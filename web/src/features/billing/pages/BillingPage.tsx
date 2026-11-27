import { Receipt, School } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { BillingOverviewDto, InvoiceDto, SchoolBillingDto } from '@/api/dto/billing';
import { errorMessage } from '@/api/dto/common';
import { useGetBillingQuery, useRequestDataExportMutation } from '@/api/endpoints/billing';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, useToast, type Column } from '@/components/ui';
import { ReadOnlyBanner } from '@/features/trust/parts/ReadOnlyBanner';
import { formatDate, formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { periodText } from '../billingLabels';
import { BillingStateBadge } from '../parts/BillingStateBadge';
import { CancelPurchaseModal } from '../parts/CancelPurchaseModal';
import { EnterpriseRequestModal } from '../parts/EnterpriseRequestModal';
import { InvoiceDrawer } from '../parts/InvoiceDrawer';
import styles from '../billing.module.css';

type Dialog = { kind: 'cancel' | 'quote'; school: SchoolBillingDto } | null;

/** Flow 4, screen 15: Subscription and billing. Every school with its plan, state and what to pay, and the invoices. */
export function BillingPage() {
  useDocumentTitle('Subscription and billing');
  const { data, isLoading, error, refetch } = useGetBillingQuery();
  return (
    <div className={styles.page}>
      <PageHeader title="Subscription and billing" subtitle={data?.trustName} />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Overview data={data} />}
      </QueryState>
    </div>
  );
}

function Overview({ data }: { data: BillingOverviewDto }) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [invoice, setInvoice] = useState<InvoiceDto | null>(null);
  const [exportData, { isLoading: exporting }] = useRequestDataExportMutation();

  const requestExport = async () => {
    try {
      await exportData().unwrap();
      toast('Request received. We will email you a download link within 2 working days.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  const actions = (b: SchoolBillingDto) => (
    <div className={styles.actions}>
      {b.pay && data.canPay && (
        <ButtonLink to={`/trust/billing/pay/${b.schoolId}`} size="sm">
          {b.pay.label}
        </ButtonLink>
      )}
      {b.pay && !data.canPay && <span className={styles.small}>An Owner pays</span>}
      {b.state === 'awaiting_quote' && !b.pay && data.canPay && (
        <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'quote', school: b })}>
          Ask for price
        </Button>
      )}
      {b.cancelUntil && data.canPay && (
        <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: 'cancel', school: b })}>
          Cancel purchase
        </Button>
      )}
      {b.state === 'blocked' && data.canPay && (
        <Button size="sm" variant="secondary" loading={exporting} onClick={() => void requestExport()}>
          Request my data
        </Button>
      )}
    </div>
  );

  const schoolColumns: Column<SchoolBillingDto>[] = [
    {
      key: 'school',
      header: 'School',
      cell: (b) => (
        <span className={styles.cellStack}>
          <Link to={`/schools/${b.schoolId}`} className={styles.rowLink}>
            <strong>{b.schoolName}</strong>
          </Link>
          <span className={styles.small}>Code {b.schoolCode}</span>
        </span>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      cell: (b) => (
        <span className={styles.cellStack}>
          <span>{b.planName ?? 'Not chosen'}</span>
          <span className={styles.small}>{b.students.toLocaleString('en-IN')} students</span>
        </span>
      ),
    },
    { key: 'state', header: 'Status', cell: (b) => <BillingStateBadge state={b.state} /> },
    { key: 'period', header: 'Period', cell: (b) => <span className={styles.muted}>{periodText(b)}</span> },
    { key: 'actions', header: 'Action', align: 'right', cell: actions },
  ];

  const invoiceColumns: Column<InvoiceDto>[] = [
    { key: 'number', header: 'Invoice', cell: (i) => <strong>{i.number}</strong> },
    { key: 'date', header: 'Date', cell: (i) => formatDate(i.issuedAt) },
    { key: 'school', header: 'School', cell: (i) => i.schoolName },
    { key: 'total', header: 'Total with GST', align: 'right', cell: (i) => formatINR(i.total) },
    { key: 'status', header: 'Status', cell: (i) => <Badge tone={i.status === 'paid' ? 'success' : 'neutral'}>{i.status === 'paid' ? 'Paid' : 'Refunded'}</Badge> },
    {
      key: 'view',
      header: 'View',
      align: 'right',
      cell: (i) => (
        <Button size="sm" variant="ghost" aria-label={`View invoice ${i.number}`} onClick={() => setInvoice(i)}>
          View
        </Button>
      ),
    },
  ];

  return (
    <>
      {data.needAttention > 0 && (
        <Alert tone="warning">
          {data.needAttention} {data.needAttention === 1 ? 'school needs' : 'schools need'} a payment. {data.canPay ? 'Use the buttons below.' : 'Ask an Owner to pay.'}
        </Alert>
      )}
      {data.trialAvailable && data.schools.length === 0 && (
        <Alert tone="info">Your {data.trialDays} day free trial starts when your first school goes Live. You choose a plan when you add the school.</Alert>
      )}

      <Card
        title="Schools"
        actions={
          data.canPay && (
            <ButtonLink to="/schools/new/basics" size="sm" variant="secondary">
              Add a school
            </ButtonLink>
          )
        }
      >
        {data.schools.length === 0 ? (
          <EmptyState icon={School} title="No schools yet">
            Each school has its own plan and payment. Add the first school to choose a plan.
          </EmptyState>
        ) : (
          <>
            <div className={styles.tableOnly}>
              <DataTable caption="Schools and their subscriptions" columns={schoolColumns} rows={data.schools} rowKey={(b) => b.schoolId} />
            </div>
            <div className={styles.cardsOnly}>
              {data.schools.map((b) => (
                <div key={b.schoolId} className={styles.rowCard}>
                  <div className={styles.rowHead}>
                    <span className={styles.cellStack}>
                      <Link to={`/schools/${b.schoolId}`} className={styles.rowLink}>
                        <strong>{b.schoolName}</strong>
                      </Link>
                      <span className={styles.small}>
                        {b.planName ?? 'No plan'} · {b.students.toLocaleString('en-IN')} students
                      </span>
                    </span>
                    <BillingStateBadge state={b.state} />
                  </div>
                  <p className={styles.muted}>{periodText(b)}</p>
                  {actions(b)}
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <Card title="Invoices">
        {data.invoices.length === 0 ? (
          <EmptyState icon={Receipt} title="No invoices yet">
            A tax invoice appears here after each payment.
          </EmptyState>
        ) : (
          <>
            <div className={styles.tableOnly}>
              <DataTable caption="Tax invoices" columns={invoiceColumns} rows={data.invoices} rowKey={(i) => i.id} />
            </div>
            <div className={styles.cardsOnly}>
              {data.invoices.map((i) => (
                <div key={i.id} className={styles.rowCard}>
                  <div className={styles.rowHead}>
                    <span className={styles.cellStack}>
                      <strong>{i.number}</strong>
                      <span className={styles.small}>
                        {formatDate(i.issuedAt)} · {i.schoolName}
                      </span>
                    </span>
                    <Badge tone={i.status === 'paid' ? 'success' : 'neutral'}>{i.status === 'paid' ? 'Paid' : 'Refunded'}</Badge>
                  </div>
                  <div className={styles.rowHead}>
                    <strong>{formatINR(i.total)}</strong>
                    <Button size="sm" variant="ghost" aria-label={`View invoice ${i.number}`} onClick={() => setInvoice(i)}>
                      View
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>

      <InvoiceDrawer invoice={invoice} onClose={() => setInvoice(null)} />
      {dialog?.kind === 'cancel' && <CancelPurchaseModal billing={dialog.school} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'quote' && <EnterpriseRequestModal schoolName={dialog.school.schoolName} students={dialog.school.students} onClose={() => setDialog(null)} />}
    </>
  );
}
