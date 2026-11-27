import { zodResolver } from '@hookform/resolvers/zod';
import { lazy, Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useRequestOtpMutation } from '@/api/endpoints/auth';
import { errorCode, errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Form, PhoneField } from '@/components/ui';
import { DEMO_TOOLS } from '@/dev/enabled';
import { applyFieldErrors, retryAfter, waitText } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { mobileSchema } from '@/lib/validation';

const schema = z.object({ mobile: mobileSchema });
type FormValues = { mobile: string };

/** Mock mode only: the demo people and their numbers (never loaded with a real backend). */
const DemoAccounts = lazy(() => import('@/dev/DemoAccounts'));

type Notice = { tone: 'danger' | 'warning'; message: string; showCreate?: boolean };

/** Flow 1, screen 1: Sign in (mobile number). */
export function SignInMobilePage() {
  useDocumentTitle('Sign in');
  const navigate = useNavigate();
  const [requestOtp, { isLoading }] = useRequestOtpMutation();
  const [notice, setNotice] = useState<Notice | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm<FormValues, unknown, FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ mobile }) => {
    setNotice(null);
    try {
      await requestOtp({ mobile }).unwrap();
      navigate('/sign-in/otp');
    } catch (e) {
      if (applyFieldErrors(e, setError)) return;
      const code = errorCode(e);
      const wait = retryAfter(e);
      if (code === 'NO_ACCOUNT') setNotice({ tone: 'danger', message: errorMessage(e), showCreate: true });
      else if (code === 'TOO_MANY_REQUESTS' || code === 'OTP_BLOCKED')
        setNotice({ tone: 'warning', message: `Too many requests. Try again in ${waitText(wait ?? 3600)}.` });
      else setNotice({ tone: 'danger', message: errorMessage(e) });
    }
  });

  return (
    <AuthLayout>
      <AuthCard
        title="Sign in"
        subtitle="Enter your mobile number. We will send a 6-digit code."
        footer={
          <>
            <Link to="/sign-in/email">Sign in with email</Link>
            <span>
              Starting a new school? <Link to="/start">Create a Trust account</Link>
            </span>
          </>
        }
      >
        <Form onSubmit={onSubmit}>
          {notice && (
            <Alert tone={notice.tone}>
              {notice.message}
              {notice.showCreate && (
                <>
                  {' '}
                  <Link to="/start">Create a Trust account</Link>
                </>
              )}
            </Alert>
          )}
          <PhoneField {...register('mobile')} error={errors.mobile?.message} required autoFocus />
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Send OTP
          </Button>
        </Form>
        {DEMO_TOOLS && (
          <Suspense fallback={null}>
            <DemoAccounts
              onPick={(mobile) => {
                setNotice(null);
                setValue('mobile', mobile, { shouldValidate: true });
                setFocus('mobile');
              }}
            />
          </Suspense>
        )}
      </AuthCard>
    </AuthLayout>
  );
}
