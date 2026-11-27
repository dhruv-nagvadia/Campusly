import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useRequestSignupOtpMutation } from '@/api/endpoints/onboarding';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, ButtonLink, Form, PhoneField } from '@/components/ui';
import { applyFieldErrors, retryAfter, waitText } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { mobileSchema } from '@/lib/validation';
import styles from '../onboarding.module.css';

const schema = z.object({ mobile: mobileSchema });
type FormValues = { mobile: string };

type Notice = { tone: 'danger' | 'warning' | 'info'; message: string; signIn?: boolean };

const NEXT_STEPS = ['Confirm your mobile number with a code', 'Tell us about your Trust and its owner', 'Pick a plan and start your 14 day free trial'];

/** Flow 2, screen 1: Start your Trust. Verifying the number comes first; nothing is stored before it. */
export function StartPage() {
  useDocumentTitle('Start your Trust');
  const navigate = useNavigate();
  const ended = useAppSelector((s) => s.onboarding.ended);
  const [requestOtp, { isLoading }] = useRequestSignupOtpMutation();
  const [notice, setNotice] = useState<Notice | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues, unknown, FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ mobile }) => {
    setNotice(null);
    try {
      await requestOtp({ mobile }).unwrap();
      navigate('/start/otp');
    } catch (e) {
      if (applyFieldErrors(e, setError)) return;
      const code = errorCode(e);
      if (code === 'HAS_WORKSPACE') setNotice({ tone: 'info', message: errorMessage(e), signIn: true });
      else if (code === 'TOO_MANY_REQUESTS' || code === 'OTP_BLOCKED')
        setNotice({ tone: 'warning', message: `Too many requests. Try again in ${waitText(retryAfter(e) ?? 3600)}.` });
      else setNotice({ tone: 'danger', message: errorMessage(e) });
    }
  });

  return (
    <AuthLayout>
      <AuthCard
        title="Start your Trust on Campusly"
        subtitle="Free for 14 days. No card needed."
        footer={
          <span>
            Already have a workspace? <Link to="/sign-in">Sign in</Link>
          </span>
        }
      >
        <ol className={styles.steps}>
          {NEXT_STEPS.map((text, i) => (
            <li key={text}>
              <span className={styles.stepNo}>{i + 1}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <Form onSubmit={onSubmit}>
          {ended && !notice && <Alert tone="warning">Your sign-up timed out. Verify your number again to continue.</Alert>}
          {notice && (
            <Alert
              tone={notice.tone}
              action={
                notice.signIn ? (
                  <ButtonLink size="sm" variant="secondary" to="/sign-in">
                    Sign in
                  </ButtonLink>
                ) : undefined
              }
            >
              {notice.message}
            </Alert>
          )}
          <PhoneField
            {...register('mobile')}
            error={errors.mobile?.message}
            helper="We send a code to confirm it is your number. It is also your sign-in."
            required
            autoFocus
          />
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Send code
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
