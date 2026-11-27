import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { CatalogDto, PaymentMethod, SchoolBillingDto } from '@/api/dto/billing';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useGetBillingCatalogQuery, useGetQuoteQuery, useGetSchoolBillingQuery, usePaySchoolMutation } from '@/api/endpoints/billing';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Form, PageHeader, useToast } from '@/components/ui';
import { useTrust } from '@/features/trust/useTrust';
import { formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { OrderEditor } from '../parts/OrderEditor';
import { PayPanel, type DemoOutcome } from '../parts/PayPanel';
import { PriceSummary } from '../parts/PriceSummary';
import { orderFromBilling, toOrder, type OrderState } from '../orderState';
import styles from '../billing.module.css';

const TITLE = { first: 'Pay for the school', renewal: 'Renew the school', restore: 'Pay and restore the school' } as const;

/** Flow 4, screen 16: Pay. First payment, renewal or restore of one school. Only an Owner can pay. */
export function PayPage() {
  const { schoolId = '' } = useParams();
  useDocumentTitle('Pay');
  const billing = useGetSchoolBillingQuery(schoolId);
  const catalog = useGetBillingCatalogQuery();
  const error = billing.error ?? catalog.error;
  return (
    <div className={styles.page}>
      <QueryState
        loading={billing.isLoading || catalog.isLoading}
        error={error}
        retry={() => {
          void billing.refetch();
          void catalog.refetch();
        }}
        lines={8}
      >
        {billing.data && catalog.data && <PayForm billing={billing.data} catalog={catalog.data} />}
      </QueryState>
    </div>
  );
}

function PayForm({ billing, catalog }: { billing: SchoolBillingDto; catalog: CatalogDto }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { caps } = useTrust();
  const [pay, { isLoading: paying }] = usePaySchoolMutation();
  const [order, setOrder] = useState<OrderState>(() => orderFromBilling(billing, catalog));
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [outcome, setOutcome] = useState<DemoOutcome>('success');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const body = toOrder(order);
  const quote = useGetQuoteQuery({ ...(body ?? { planKey: '', students: 0, addOns: [] }), schoolId: billing.schoolId }, { skip: !body });
  const q = quote.data;

  // A coupon the server refuses is dropped from the order so the price stays honest.
  useEffect(() => {
    if (q?.couponError && order.couponCode) setOrder((o) => ({ ...o, couponCode: '' }));
  }, [q?.couponError, order.couponCode]);

  const back = '/trust/billing';
  const kind = billing.pay?.kind;

  if (!kind) {
    return (
      <>
        <PageHeader title="Pay" breadcrumb={[{ label: 'Subscription and billing', to: back }, { label: billing.schoolName }]} />
        <Alert tone="info" action={<ButtonLink to={back} size="sm" variant="secondary">Back to billing</ButtonLink>}>
          Nothing to pay for {billing.schoolName} right now.
        </Alert>
      </>
    );
  }
  if (!caps.ownerActions) {
    return (
      <>
        <PageHeader title="Pay" breadcrumb={[{ label: 'Subscription and billing', to: back }, { label: billing.schoolName }]} />
        <Alert tone="warning">Only an Owner can pay. Ask an Owner of the Trust to pay for {billing.schoolName}.</Alert>
      </>
    );
  }

  const onSubmit = async () => {
    setSubmitted(true);
    setFormError(null);
    if (!body) return;
    try {
      const res = await pay({ id: billing.schoolId, body: { ...body, method, demoOutcome: outcome } }).unwrap();
      toast(`Payment received. Invoice ${res.invoice.number} is ready.`);
      navigate(kind === 'restore' ? `/schools/${billing.schoolId}` : back, { replace: true });
    } catch (e) {
      const code = errorCode(e);
      if (code === 'COUPON_INVALID') setOrder((o) => ({ ...o, couponCode: '' }));
      setFormError(errorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title={TITLE[kind]}
        subtitle={`${billing.schoolName} · ${billing.schoolCode}`}
        breadcrumb={[{ label: 'Subscription and billing', to: back }, { label: billing.schoolName }]}
      />
      {billing.state === 'grace' && <Alert tone="warning">This school is read-only until you pay.</Alert>}
      {billing.state === 'blocked' && <Alert tone="danger">This school is blocked. Its data is kept. After you pay, everything continues as it was.</Alert>}
      {billing.slab.over === 'upgrade' && (
        <Alert tone="info">
          This school has {billing.slab.studentsNow.toLocaleString('en-IN')} students, more than its plan covers. We have chosen the plan that fits.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <Form
        onSubmit={(e) => {
          e.preventDefault();
          void onSubmit();
        }}
      >
        <div className={styles.cols}>
          <Card title="Plan">
            <OrderEditor catalog={catalog} value={order} onChange={setOrder} quote={q} showErrors={submitted} />
          </Card>
          <div className={`${styles.stack} ${styles.sticky}`}>
            <Card title="Price">
              <div className={styles.stack}>
                {q ? <PriceSummary quote={q} /> : <p className={styles.muted}>Enter the number of students to see the price.</p>}
                <p className={styles.small}>The tax invoice is made out to your Trust, with this school on the line.</p>
              </div>
            </Card>
            <Card title="Payment">
              <div className={styles.stack}>
                <PayPanel method={method} onMethod={setMethod} outcome={outcome} onOutcome={setOutcome} />
                <div className={styles.pageActions}>
                  <ButtonLink to={back} variant="secondary">
                    Cancel
                  </ButtonLink>
                  <Button type="submit" loading={paying} disabled={!q || q.needsQuote}>
                    {q && !q.needsQuote ? `Pay ${formatINR(q.total)}` : 'Pay'}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </Form>
    </>
  );
}
