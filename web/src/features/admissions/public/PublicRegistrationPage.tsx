import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { AgeCheckDto, PublicRegisterResultDto } from '@/api/dto/admissions';
import type { OtpChallengeDto } from '@/api/dto/auth';
import { useGetPublicRegistrationQuery, useRequestPublicRegistrationOtpMutation, useSubmitPublicRegistrationMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Form, OtpField, Select } from '@/components/ui';
import { ageCheck } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatDate, formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { publicRegisterSchema } from '@/lib/validationAdmissions';
import { realDate } from '@/lib/validationStudents';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import { AddressBlock, childBody, ChildFields, emptyRegistration, ExtrasFields, ParentFields, type RegistrationFormState } from '../parts/RegistrationFields';
import { PublicShell } from './PublicShell';
import styles from '../admissions.module.css';

const PAYMENT_FAILED = 'Payment failed. Your details are saved. Try again.';

/** Flow 10, screen 18: a parent registers the child from a phone and pays the registration fee. The mobile is confirmed with a code first. */
export function PublicRegistrationPage() {
  const { token = '' } = useParams();
  useDocumentTitle('Registration');
  const page = useGetPublicRegistrationQuery(token);
  const [requestOtp, requesting] = useRequestPublicRegistrationOtpMutation();
  const [submit, submitting] = useSubmitPublicRegistrationMutation();
  const data = page.data;
  const today = istDay(Date.now());

  const [form, setForm] = useState<RegistrationFormState>(emptyRegistration);
  const [seeded, setSeeded] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [challenge, setChallenge] = useState<OtpChallengeDto | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<PublicRegisterResultDto | null>(null);
  const set = (patch: Partial<RegistrationFormState>) => setForm((f) => ({ ...f, ...patch }));

  // Fill the form once from the enquiry the school already has.
  if (data && !seeded && data.state === 'form') {
    setSeeded(true);
    const p = data.prefill;
    if (p) setForm((f) => ({ ...f, firstName: p.firstName, lastName: p.lastName, gender: p.gender ?? '', dob: p.dob ?? '', classKey: p.classKey ?? '', fatherName: p.parentName, fatherMobile: p.mobile, source: p.source }));
  }

  const invalid = page.error ? errorCode(page.error) === 'LINK_INVALID' : false;
  const minAges = Object.fromEntries((data?.classes ?? []).map((c) => [c.key, c.minAge]));
  const cls = data?.classes.find((c) => c.key === form.classKey);
  let age: AgeCheckDto | null = null;
  if (data && form.classKey && realDate(form.dob)) {
    const r = ageCheck(form.dob, form.classKey, data.cutoffDate, minAges);
    const line = `Age on ${formatDate(r.cutoff)} is ${r.years} y ${r.months} m`;
    age = {
      status: r.status,
      years: r.years,
      months: r.months,
      minYears: r.minYears,
      cutoff: r.cutoff,
      line,
      belowMessage: r.status === 'below_minimum' ? `${line}; ${cls?.label ?? 'this class'} needs ${r.minYears}+. Please visit the school office to register this child.` : null,
    };
  }
  const below = age?.status === 'below_minimum';
  const fee = data?.fee ?? 0;

  const buildBody = (challengeId: string, otp: string) => ({ ...childBody(form, data?.extras ?? []), challengeId, otp });

  const onContinue = async () => {
    setFormError(null);
    const parsed = publicRegisterSchema.safeParse(buildBody('pending', '000000'));
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (below) next.dob = age?.belowMessage ?? 'Below the minimum age';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      setChallenge(await requestOtp(token).unwrap());
      setCode('');
      setCodeError(null);
      setFailed(null);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const onPay = async (value: string) => {
    if (!challenge || value.length !== 6 || submitting.isLoading) return;
    setCodeError(null);
    setFailed(null);
    const body = buildBody(challenge.challengeId, value);
    const parsed = publicRegisterSchema.safeParse(body);
    if (!parsed.success) {
      setChallenge(null);
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    try {
      setDone(await submit({ token, body }).unwrap());
    } catch (e) {
      const c = errorCode(e);
      if (c === 'OTP_INVALID' || c === 'OTP_EXPIRED' || c === 'CHALLENGE_NOT_FOUND') {
        setCode('');
        setCodeError(errorMessage(e));
      } else if (c === 'PAYMENT_FAILED') setFailed(PAYMENT_FAILED);
      else if (c === 'ADMISSIONS_CLOSED' || c === 'ALREADY_REGISTERED') {
        setChallenge(null);
        void page.refetch();
      } else {
        const fields = serverFields(e);
        if (fields) {
          setChallenge(null);
          setErrors(fields);
          focusFirstError();
        } else setFailed(errorMessage(e));
      }
    }
  };

  const payLabel = fee > 0 ? `Pay Rs ${fee.toLocaleString('en-IN')} and register` : 'Register';

  if (done) {
    return (
      <PublicShell school={data?.schoolName} title="Registration">
        <div className={styles.stack}>
          <Alert tone="success" title={`Registered. Application no. ${done.number}`}>
            <span className={styles.inline}>
              <CheckCircle2 size={16} aria-hidden="true" />
              {done.receiptNo ? `Receipt ${done.receiptNo} for ${formatINR(done.feeAmount)} is sent on WhatsApp.` : 'The school will contact you.'}
            </span>
          </Alert>
          <p className={styles.muted}>Next, upload the papers the school needs. You can do this now or later from the link on WhatsApp.</p>
          <ButtonLink to={done.documentsPath} fullWidth>
            Upload papers
          </ButtonLink>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell school={data?.schoolName} title="Registration" subtitle={data && data.state === 'form' ? `Admissions for ${data.yearName}. Fill in the details and pay the registration fee.` : undefined}>
      <QueryState loading={page.isLoading} error={invalid ? null : page.error} retry={() => void page.refetch()} lines={8}>
        {invalid && <Alert tone="danger">This link is not valid. Ask the school for a new link.</Alert>}
        {data?.state === 'closed' && <Alert tone="warning">Admissions are closed. Please contact the school.</Alert>}
        {data?.state === 'registered' && data.registered && (
          <div className={styles.stack}>
            <Alert tone="success" title={`Registered. Application no. ${data.registered.number}`}>
              This child is already registered with the school.
            </Alert>
            <ButtonLink to={data.registered.documentsPath} fullWidth>
              Upload papers
            </ButtonLink>
          </div>
        )}
        {data?.state === 'form' && !challenge && (
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              void onContinue();
            }}
          >
            {formError && <Alert tone="danger">{formError}</Alert>}
            {Object.values(errors).some(Boolean) && <Alert tone="danger">Some fields need your attention. They are marked below.</Alert>}
            <h2 className={styles.letterTitle}>Child</h2>
            <ChildFields form={form} set={set} errors={errors} classes={data.classes} today={today} age={age} />
            <h2 className={styles.letterTitle}>Parents</h2>
            <ParentFields form={form} set={set} errors={errors} />
            <h2 className={styles.letterTitle}>Address</h2>
            <AddressBlock form={form} set={set} errors={errors} />
            {data.extras.length > 0 && (
              <>
                <h2 className={styles.letterTitle}>More details</h2>
                <ExtrasFields form={form} set={set} errors={errors} extras={data.extras} />
              </>
            )}
            <Select
              label="How did you hear about us"
              value={form.source}
              onChange={(e) => set({ source: e.target.value })}
              options={[{ value: '', label: 'Not given' }, ...data.sources.map((s) => ({ value: s, label: s }))]}
            />
            <Button type="submit" size="lg" fullWidth loading={requesting.isLoading} disabled={below}>
              Continue
            </Button>
            {below && <p className={styles.small}>Age relaxation can be asked for at the school office.</p>}
          </Form>
        )}
        {data?.state === 'form' && challenge && (
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              void onPay(code);
            }}
          >
            <p className={styles.muted}>
              We sent a 6-digit code to <strong>{challenge.maskedMobile}</strong>. Enter it to confirm this number.
            </p>
            {codeError && <Alert tone="danger">{codeError}</Alert>}
            {failed && <Alert tone="danger">{failed}</Alert>}
            <OtpField value={code} onChange={setCode} error={!!codeError} disabled={submitting.isLoading} autoFocus />
            <div className={styles.previewBox}>
              <span className={styles.small}>Child</span>
              <span className={styles.previewValue}>
                {form.firstName.trim()} {form.lastName.trim()} · {cls?.label}
              </span>
              <span className={styles.small}>{fee > 0 ? `Registration fee ${formatINR(fee)}, paid by UPI.` : 'No registration fee for this school.'}</span>
            </div>
            <Button type="submit" size="lg" fullWidth loading={submitting.isLoading} disabled={code.length !== 6}>
              {payLabel}
            </Button>
            <Button variant="ghost" fullWidth onClick={() => void onContinue()} disabled={submitting.isLoading} loading={requesting.isLoading}>
              Send a new code
            </Button>
            <Button variant="ghost" fullWidth onClick={() => setChallenge(null)} disabled={submitting.isLoading}>
              Edit the details
            </Button>
          </Form>
        )}
      </QueryState>
    </PublicShell>
  );
}
