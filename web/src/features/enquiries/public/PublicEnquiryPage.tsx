import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { PublicOtpDto, PublicOtpRequest } from '@/api/dto/enquiries';
import { useGetPublicSchoolQuery, useRequestPublicOtpMutation, useResendPublicOtpMutation, useSubmitPublicEnquiryMutation } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Checkbox, Form, OtpField, PhoneField, Select, TextField } from '@/components/ui';
import { ADMISSIONS_CLOSED } from '@/domain/enquiries';
import { PublicShell } from '@/features/admissions/public/PublicShell';
import { resolverFor } from '@/features/schools/resolver';
import { formatCountdown } from '@/lib/format';
import { applyFieldErrors, retryAfter, waitText } from '@/lib/forms';
import { useCountdown, useDocumentTitle } from '@/lib/hooks';
import { CONSENT_LINE, publicEnquirySchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

interface FormValues {
  firstName: string;
  lastName: string;
  dob: string;
  classKey: string;
  parentName: string;
  mobile: string;
  source: string;
  referredBy: string;
  consent: boolean;
}

interface OtpState extends PublicOtpDto {
  startedAt: number;
}

const toRequest = (v: FormValues, tag: string | null): PublicOtpRequest => ({
  firstName: v.firstName,
  lastName: v.lastName,
  dob: v.dob,
  classKey: v.classKey,
  parentName: v.parentName,
  mobile: v.mobile,
  source: v.source,
  referredBy: v.source === 'Parent referral' ? v.referredBy : undefined,
  consent: v.consent,
  ...(tag ? { tag } : {}),
});

/**
 * Flow 10, screen 17: a parent sends an enquiry from a phone. No sign in. The mobile is confirmed with a code, then the school calls.
 * Only English text exists for now, so the language choice is shown disabled (see brief question QC5).
 */
export function PublicEnquiryPage() {
  const { schoolCode = '' } = useParams();
  const [params] = useSearchParams();
  const tag = params.get('tag');
  useDocumentTitle('Admission enquiry');
  const school = useGetPublicSchoolQuery(schoolCode);
  const [requestOtp, requesting] = useRequestPublicOtpMutation();
  const [resendOtp, resending] = useResendPublicOtpMutation();
  const [submit, submitting] = useSubmitPublicEnquiryMutation();
  const [otp, setOtp] = useState<OtpState | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<{ message: string; cells: boolean } | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [done, setDone] = useState<{ message: string; prospectusPath: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: resolverFor<FormValues>((v) => publicEnquirySchema.safeParse(toRequest(v, tag))),
    defaultValues: { firstName: '', lastName: '', dob: '', classKey: '', parentName: '', mobile: '', source: '', referredBy: '', consent: false },
  });
  const source = watch('source');
  const wait = useCountdown(otp ? otp.startedAt + otp.resendAfterSec * 1000 : null);

  const onSend = handleSubmit(async (values) => {
    setFormError(null);
    setBlocked(null);
    try {
      const result = await requestOtp({ code: schoolCode, body: toRequest(values, tag) }).unwrap();
      setOtp({ ...result, startedAt: Date.now() });
      setCode('');
      setCodeError(null);
    } catch (e) {
      if (errorCode(e) === 'OTP_BLOCKED') {
        setBlocked(`Too many wrong codes. Try again in ${waitText(retryAfter(e) ?? 900)}.`);
        return;
      }
      if (!applyFieldErrors<FormValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const verify = async (value: string) => {
    if (value.length !== 6 || !otp || submitting.isLoading) return;
    setCodeError(null);
    try {
      setDone(await submit({ code: schoolCode, body: { ...toRequest(getValues(), tag), challengeId: otp.challengeId, otp: value } }).unwrap());
    } catch (e) {
      const c = errorCode(e);
      if (c === 'OTP_BLOCKED') {
        setOtp(null);
        setBlocked(`Too many wrong codes. Try again in ${waitText(retryAfter(e) ?? 900)}.`);
        return;
      }
      if (c === 'ADMISSIONS_CLOSED') {
        void school.refetch();
        setOtp(null);
        return;
      }
      setCode('');
      setCodeError({ message: errorMessage(e), cells: c === 'OTP_INVALID' });
    }
  };

  const onResend = async () => {
    if (!otp) return;
    try {
      const result = await resendOtp({ code: schoolCode, challengeId: otp.challengeId }).unwrap();
      setOtp({ ...result, startedAt: Date.now() });
      setCode('');
      setCodeError(null);
    } catch (e) {
      setCodeError({ message: errorMessage(e), cells: false });
    }
  };

  const data = school.data;
  const shellName = data?.schoolName;

  if (done) {
    return (
      <PublicShell school={shellName} title="Admission enquiry">
        <div className={styles.done}>
          <Alert tone="success" title={done.message}>
            <span className={styles.inline}>
              <CheckCircle2 size={16} aria-hidden="true" />
              We sent the school details to your WhatsApp.
            </span>
          </Alert>
          <ButtonLink to={done.prospectusPath} variant="secondary" fullWidth>
            Open the school page
          </ButtonLink>
        </div>
      </PublicShell>
    );
  }

  return (
    <PublicShell school={shellName} title="Admission enquiry" subtitle={data?.open ? 'Tell us about your child. The school will call you.' : undefined}>
      <QueryState loading={school.isLoading} error={school.error} retry={() => void school.refetch()} lines={6}>
        {data && !data.open && <Alert tone="warning">{ADMISSIONS_CLOSED}</Alert>}
        {data && data.open && !otp && (
          <Form onSubmit={onSend}>
            {formError && <Alert tone="danger">{formError}</Alert>}
            {blocked && <Alert tone="danger">{blocked}</Alert>}
            <Select
              label="Language"
              value="English"
              disabled
              onChange={() => undefined}
              options={[
                { value: 'English', label: 'English' },
                { value: 'Gujarati', label: 'Gujarati (not ready yet)', disabled: true },
                { value: 'Hindi', label: 'Hindi (not ready yet)', disabled: true },
              ]}
              helper="This page is in English for now."
            />
            <PhoneField {...register('mobile')} label="Your mobile number" required autoComplete="tel-national" helper="We send a code to this number." error={errors.mobile?.message} />
            <TextField {...register('parentName')} label="Parent name" required autoComplete="name" error={errors.parentName?.message} />
            <div className={styles.pair}>
              <TextField {...register('firstName')} label="Child's first name" required autoComplete="off" error={errors.firstName?.message} />
              <TextField {...register('lastName')} label="Child's surname" required autoComplete="off" error={errors.lastName?.message} />
            </div>
            <TextField {...register('dob')} label="Child's date of birth" type="date" error={errors.dob?.message} />
            <Select {...register('classKey')} label="Class wanted" required placeholder="Choose a class" options={data.classes.map((c) => ({ value: c.key, label: c.label }))} error={errors.classKey?.message} />
            <Select {...register('source')} label="How you heard about us" required placeholder="Choose one" options={data.sources.map((s) => ({ value: s, label: s }))} error={errors.source?.message} />
            {source === 'Parent referral' && <TextField {...register('referredBy')} label="Who told you" required autoComplete="off" error={errors.referredBy?.message} />}
            <Checkbox {...register('consent')} label={CONSENT_LINE} error={errors.consent?.message} />
            <Button type="submit" size="lg" fullWidth loading={requesting.isLoading}>
              Send OTP
            </Button>
          </Form>
        )}
        {data && data.open && otp && (
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              void verify(code);
            }}
          >
            <p className={styles.muted}>
              We sent a 6-digit code to <strong>{otp.maskedMobile}</strong>. Enter it to send your enquiry.
            </p>
            {codeError && <Alert tone="danger">{codeError.message}</Alert>}
            <OtpField value={code} onChange={setCode} onComplete={(v) => void verify(v)} error={codeError?.cells} disabled={submitting.isLoading} autoFocus />
            <Button type="submit" size="lg" fullWidth loading={submitting.isLoading} disabled={code.length !== 6}>
              Send enquiry
            </Button>
            <div className={styles.resendRow}>
              {wait > 0 ? (
                <span className={styles.muted}>Resend code in {formatCountdown(wait)}</span>
              ) : (
                <Button variant="ghost" onClick={() => void onResend()} loading={resending.isLoading}>
                  Resend code
                </Button>
              )}
              <Button variant="ghost" onClick={() => setOtp(null)} disabled={submitting.isLoading}>
                Change details
              </Button>
            </div>
          </Form>
        )}
      </QueryState>
    </PublicShell>
  );
}
