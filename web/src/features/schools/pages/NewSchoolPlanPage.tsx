import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import type { CatalogDto } from '@/api/dto/billing';
import { errorMessage } from '@/api/dto/common';
import type { NewSchoolDefaultsDto } from '@/api/dto/school';
import { useGetBillingCatalogQuery, useGetQuoteQuery } from '@/api/endpoints/billing';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { WizardActions } from '@/components/layout/WizardActions';
import { Alert, Button, Card, Form, Radio, RadioGroup, Skeleton } from '@/components/ui';
import { OrderEditor } from '@/features/billing/parts/OrderEditor';
import { PriceSummary } from '@/features/billing/parts/PriceSummary';
import { studentsError, toOrder, type OrderState } from '@/features/billing/orderState';
import { useDocumentTitle } from '@/lib/hooks';
import { planSaved } from '../newSchoolSlice';
import { NewSchoolFrame, NEW_SCHOOL_PATHS } from '../parts/NewSchoolFrame';
import styles from '../schools.module.css';
import billing from '@/features/billing/billing.module.css';

/** Flow 4, screen 4: New school, step 4 of 5. Students, plan, add-ons and coupon. The price comes from the billing catalogue. */
export function NewSchoolPlanPage() {
  useDocumentTitle('New school');
  const ready = useAppSelector((s) => !!s.newSchool.basics && !!s.newSchool.profile && !!s.newSchool.identifiers);
  if (!ready) return <Navigate to={NEW_SCHOOL_PATHS[0]} replace />;
  return (
    <NewSchoolFrame step={3} title="Plan" subtitle="Each school has its own plan and is paid for separately. Every plan has every feature.">
      {(defaults) => <PlanStep defaults={defaults} />}
    </NewSchoolFrame>
  );
}

function PlanStep({ defaults }: { defaults: NewSchoolDefaultsDto }) {
  const catalog = useGetBillingCatalogQuery();
  if (catalog.isLoading) return <Skeleton lines={6} />;
  if (catalog.error || !catalog.data) {
    return (
      <Alert tone="danger" action={<Button size="sm" variant="secondary" onClick={() => void catalog.refetch()}>Try again</Button>}>
        {errorMessage(catalog.error)}
      </Alert>
    );
  }
  return <PlanForm defaults={defaults} catalog={catalog.data} />;
}

function PlanForm({ defaults, catalog }: { defaults: NewSchoolDefaultsDto; catalog: CatalogDto }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const saved = useAppSelector((s) => s.newSchool.plan);
  const [order, setOrder] = useState<OrderState>(() => ({
    planKey: saved?.planKey ?? catalog.plans.find((p) => p.maxStudents !== null)?.key ?? '',
    students: saved ? String(saved.students) : '',
    addOns: Object.fromEntries((saved?.addOns ?? []).map((a) => [a.key, a.quantity])),
    couponInput: saved?.couponCode ?? '',
    couponCode: saved?.couponCode ?? '',
  }));
  const [trial, setTrial] = useState<boolean>(saved?.startTrial ?? false);
  const [submitted, setSubmitted] = useState(false);

  const body = toOrder(order);
  const quote = useGetQuoteQuery(body ?? { planKey: '', students: 0, addOns: [] }, { skip: !body });
  const q = quote.data;
  const plan = catalog.plans.find((p) => p.key === order.planKey);
  const enterprise = plan?.maxStudents === null;
  const canTrial = defaults.trialAvailable && !enterprise;
  const startTrial = canTrial && trial;

  const onSubmit = () => {
    setSubmitted(true);
    if (!body || studentsError(order.students)) return;
    // A coupon the server refuses is dropped so the saved plan only holds what will really be charged.
    const couponCode = q?.couponError ? undefined : body.couponCode;
    dispatch(planSaved({ ...body, couponCode, startTrial }));
    navigate(NEW_SCHOOL_PATHS[4]);
  };

  return (
    <Form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Card title="Students and plan">
        <OrderEditor catalog={catalog} value={order} onChange={setOrder} quote={q} showErrors={submitted} />
      </Card>

      {enterprise && (
        <Alert tone="info" title="Enterprise is priced for your school">
          Create the school now. We agree the price with you, then an Owner pays from Subscription and billing. The free trial is not available with Enterprise.
        </Alert>
      )}

      {canTrial && (
        <Card title="How do you want to start?">
          <RadioGroup legend="Start">
            <Radio
              name="start"
              checked={trial}
              onChange={() => setTrial(true)}
              label={`Free trial for ${defaults.trialDays} days`}
              helper="One free trial for the whole Trust. It starts on the day this school goes Live. Pay before it ends to keep going."
            />
            <Radio name="start" checked={!trial} onChange={() => setTrial(false)} label="Pay now" helper="The 12 months still start only when the school goes Live." />
          </RadioGroup>
        </Card>
      )}

      <Card title="Price">
        <div className={billing.stack}>
          {q ? <PriceSummary quote={q} /> : <p className={styles.muted}>Enter the number of students to see the price.</p>}
          {q && !q.needsQuote && <p className={styles.small}>{startTrial ? 'You pay this before the free trial ends.' : 'You pay this on the next step. GST is included in the total.'}</p>}
        </div>
      </Card>

      <WizardActions backTo={NEW_SCHOOL_PATHS[2]} nextDisabled={submitted && !body} />
    </Form>
  );
}
