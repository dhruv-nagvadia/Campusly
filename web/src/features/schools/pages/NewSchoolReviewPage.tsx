import { Pencil } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import type { PaymentMethod } from '@/api/dto/billing';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { NewSchoolDefaultsDto } from '@/api/dto/school';
import { useGetQuoteQuery, usePaySchoolMutation } from '@/api/endpoints/billing';
import { useCreateSchoolMutation } from '@/api/endpoints/schools';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { WizardActions } from '@/components/layout/WizardActions';
import { Alert, Card, Form, KeyValueList, Select, useToast } from '@/components/ui';
import { PayPanel, type DemoOutcome } from '@/features/billing/parts/PayPanel';
import { PriceSummary } from '@/features/billing/parts/PriceSummary';
import { formatINR } from '@/lib/format';
import {
  CAMPUS_LABELS,
  defaultStartMonth,
  INTAKE_LABELS,
  MANAGEMENT_LABELS,
  MONTH_NAMES,
  monthName,
  packSummary,
  rangeLabel,
} from '@/domain/school';
import { useDocumentTitle } from '@/lib/hooks';
import { newSchoolCleared, yearStartMonthChanged } from '../newSchoolSlice';
import { NewSchoolFrame, NEW_SCHOOL_PATHS } from '../parts/NewSchoolFrame';
import styles from '../schools.module.css';

/** Flow 4, screen 5: New school, step 5 of 5. Check everything, pay, then create. Departments and subjects load with it. */
export function NewSchoolReviewPage() {
  useDocumentTitle('New school');
  const state = useAppSelector((s) => s.newSchool);
  if (!state.basics || !state.profile || !state.identifiers) return <Navigate to={NEW_SCHOOL_PATHS[0]} replace />;
  if (!state.plan) return <Navigate to={NEW_SCHOOL_PATHS[3]} replace />;
  return (
    <NewSchoolFrame step={4} title="Review and pay" subtitle="Check the details. You can change most of them later.">
      {(defaults) => <ReviewForm defaults={defaults} />}
    </NewSchoolFrame>
  );
}

function EditLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} aria-label={`Edit ${label}`} className={styles.editLink}>
      <Pencil size={14} aria-hidden="true" /> Edit
    </Link>
  );
}

function ReviewForm({ defaults }: { defaults: NewSchoolDefaultsDto }) {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const toast = useToast();
  const { basics, profile, identifiers, plan, yearStartMonth } = useAppSelector((s) => s.newSchool);
  const [create, { isLoading: creating }] = useCreateSchoolMutation();
  const [pay, { isLoading: paying }] = usePaySchoolMutation();
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [outcome, setOutcome] = useState<DemoOutcome>('success');
  const isLoading = creating || paying;
  const quote = useGetQuoteQuery(plan ?? { planKey: '', students: 0, addOns: [] }, { skip: !plan });
  const q = quote.data;
  const [error, setError] = useState<string | null>(null);
  const created = useRef(false);

  // The entries are cleared once the page is gone, so the guard above does not send the person back to step 1.
  useEffect(
    () => () => {
      if (created.current) dispatch(newSchoolCleared());
    },
    [dispatch],
  );

  const ranges = useMemo(() => profile?.ranges ?? [], [profile]);
  const month = yearStartMonth ?? defaultStartMonth(ranges);
  const pack = useMemo(() => packSummary(ranges, profile?.campus ?? 'day'), [ranges, profile?.campus]);

  if (!basics || !profile || !identifiers || !plan) return null;

  // What the button does: pay now (an Owner, fixed price, no trial), or create and leave the payment for later.
  const payNow = defaults.canPay && !plan.startTrial && !!q && !q.needsQuote;
  const submitLabel = payNow ? `Create school and pay ${formatINR(q?.total ?? 0)}` : plan.startTrial ? 'Create school, start free trial' : 'Create school';

  const onSubmit = async () => {
    setError(null);
    try {
      const school = await create({ ...basics, ...profile, ...identifiers, yearStartMonth: month, billing: plan }).unwrap();
      created.current = true;
      if (payNow) {
        try {
          const res = await pay({ id: school.id, body: { ...plan, method, demoOutcome: outcome } }).unwrap();
          toast(`${basics.name} created and paid. Invoice ${res.invoice.number} is ready.`);
        } catch {
          // The school exists; only the payment failed. The Owner can pay again from Subscription and billing.
          toast(`${basics.name} was created but the payment did not go through. Pay from Subscription and billing.`, 'danger');
        }
      } else {
        toast(`${basics.name} created. Departments and subjects loaded.`);
      }
      navigate(`/schools/${school.id}`, { replace: true });
    } catch (e) {
      const code = errorCode(e);
      if (code === 'CODE_TAKEN') {
        setError('Another school uses this code. Go back and change the short code.');
      } else {
        setError(errorMessage(e));
      }
    }
  };

  return (
    <Form
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
    >
      {error && <Alert tone="danger">{error}</Alert>}
      {!identifiers.udise && <Alert tone="warning">UDISE+ code is missing. You can create the school now, but it cannot go Live until the code is added.</Alert>}

      <Card
        title="Basics"
        actions={<EditLink to={NEW_SCHOOL_PATHS[0]} label="basics" />}
      >
        <KeyValueList
          items={[
            { label: 'School name', value: basics.name },
            { label: 'Short code', value: basics.code },
            { label: 'City', value: basics.city },
            { label: 'Address', value: basics.address || basics.district || basics.pin ? [basics.address, basics.district, basics.state, basics.pin].filter(Boolean).join(', ') : '' },
            { label: 'Phone', value: basics.phone },
            { label: 'Email', value: basics.email },
            { label: 'Logo', value: basics.logoName },
          ]}
        />
      </Card>

      <Card title="School profile" actions={<EditLink to={NEW_SCHOOL_PATHS[1]} label="school profile" />}>
        <KeyValueList
          items={[
            {
              label: 'Boards and classes',
              value: (
                <ul className={styles.rangeList}>
                  {ranges.map((r, i) => (
                    <li key={i}>{rangeLabel(r)}</li>
                  ))}
                </ul>
              ),
            },
            { label: 'Management', value: MANAGEMENT_LABELS[profile.management] },
            { label: 'Campus', value: CAMPUS_LABELS[profile.campus] },
            { label: 'Students', value: INTAKE_LABELS[profile.intake] },
          ]}
        />
      </Card>

      <Card title="Identifiers" actions={<EditLink to={NEW_SCHOOL_PATHS[2]} label="identifiers" />}>
        <KeyValueList
          items={[
            { label: 'UDISE+ code', value: identifiers.udise },
            { label: 'Affiliation number', value: identifiers.affiliationNo },
            { label: 'School code', value: identifiers.schoolCode },
            { label: 'Recognition number', value: identifiers.recognitionNo },
            { label: 'Recognition date', value: identifiers.recognitionDate },
          ]}
        />
      </Card>

      <Card title="Plan and payment" actions={<EditLink to={NEW_SCHOOL_PATHS[3]} label="plan" />}>
        <div className={styles.stack}>
          {q ? <PriceSummary quote={q} /> : <p className={styles.muted}>Calculating the price...</p>}
          {plan.startTrial && <Alert tone="info">Free trial: no payment now. It starts when the school goes Live. Pay before it ends to keep going.</Alert>}
          {!plan.startTrial && !defaults.canPay && q && !q.needsQuote && (
            <Alert tone="info">The school is created now and waits for an Owner to pay from Subscription and billing before it can go Live.</Alert>
          )}
          {q?.needsQuote && <Alert tone="info">The school is created now. We agree the Enterprise price with you; ask for it from Subscription and billing.</Alert>}
          {payNow && <PayPanel method={method} onMethod={setMethod} outcome={outcome} onOutcome={setOutcome} />}
          {payNow && <p className={styles.small}>The 12 months start on the day the school goes Live, not today. You can cancel for a full refund within the refund window if it has not gone Live.</p>}
        </div>
      </Card>

      <Card title="Academic year">
        <Select
          label="Year starts in"
          value={String(month)}
          onChange={(e) => dispatch(yearStartMonthChanged(Number(e.target.value)))}
          options={MONTH_NAMES.map((name, i) => ({ value: String(i + 1), label: name }))}
          helper={`CBSE and ICSE schools usually start in April, GSEB in June. Chosen for you: ${monthName(defaultStartMonth(ranges))}.`}
        />
      </Card>

      <Card title="What we will set up">
        <div className={styles.stack}>
          <p className={styles.muted}>When you create the school, these load automatically. You can change them later.</p>
          <ul className={styles.bullets}>
            <li>
              {pack.departments.filter((d) => d.on).length} departments: {pack.departments.filter((d) => d.on).map((d) => d.name).join(', ')}.
            </li>
            {pack.departments.some((d) => !d.on) && <li>{pack.departments.filter((d) => !d.on).map((d) => d.name).join(', ')} is loaded but switched off for a day school.</li>}
            {pack.subjects.map((s) => (
              <li key={s.label}>
                {s.label}: {s.perClass}.
              </li>
            ))}
          </ul>
          {pack.activityOnly && <p className={styles.muted}>Pre-primary classes are activity based. They start with four subjects (Language, Numeracy, Art and Craft, Play and Activity); the timetable comes later.</p>}
        </div>
      </Card>

      <WizardActions backTo={NEW_SCHOOL_PATHS[3]} nextLabel={submitLabel} nextLoading={isLoading} />
    </Form>
  );
}
