import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useConsoleSmsFallbackMutation, useConsoleTwoStepMutation } from '@/api/endpoints/auth';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Form, OtpField, TextField, useToast } from '@/components/ui';
import { retryAfter, waitText } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { nextAuthPath } from '../auth/nextStep';

type Method = 'totp' | 'sms' | 'backup';

/** Flow 1, screen 15: second step. Authenticator code, SMS code or a one-time backup code. */
export function ConsoleTwoStepPage() {
  useDocumentTitle('Second step');
  const navigate = useNavigate();
  const toast = useToast();
  const challenge = useAppSelector((s) => s.authFlow.console);
  const [verify, { isLoading }] = useConsoleTwoStepMutation();
  const [sendSms, { isLoading: sending }] = useConsoleSmsFallbackMutation();
  const [method, setMethod] = useState<Method>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState<string | null>(null);

  if (!challenge) return <Navigate to="/console/sign-in" replace />;
  if (challenge.needsSetup) return <Navigate to="/console/setup" replace />;

  const change = (next: Method) => {
    setMethod(next);
    setCode('');
    setError(null);
  };

  const submit = async (value: string) => {
    if (isLoading || !value) return;
    setError(null);
    try {
      const res = await verify({ challengeId: challenge.challengeId, method, code: value }).unwrap();
      if (method === 'backup' && challenge.backupCodesLeft - 1 <= 2) toast(`You have ${Math.max(0, challenge.backupCodesLeft - 1)} backup codes left. Make new ones soon.`, 'warning');
      navigate(nextAuthPath(res.session), { replace: true });
    } catch (e) {
      setCode('');
      if (errorCode(e) === 'ACCOUNT_LOCKED') setLocked(`Too many attempts. Try again in ${waitText(retryAfter(e) ?? 900)}.`);
      else setError(errorMessage(e));
    }
  };

  const useSms = async () => {
    setError(null);
    try {
      const res = await sendSms({ challengeId: challenge.challengeId }).unwrap();
      change('sms');
      toast(`Code sent to ${res.maskedMobile}`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (locked) {
    return (
      <AuthLayout variant="console">
        <AuthCard title="Console locked" subtitle={locked} footer={<Link to="/console/sign-in">Back to sign in</Link>} />
      </AuthLayout>
    );
  }

  const label = method === 'sms' ? `Code sent to ${challenge.maskedMobile}` : method === 'backup' ? 'Backup code' : 'Code from your authenticator app';

  return (
    <AuthLayout variant="console">
      <AuthCard
        title="Second step"
        subtitle={label}
        footer={
          <>
            {method !== 'totp' && (
              <Button variant="ghost" onClick={() => change('totp')}>
                Use the authenticator app
              </Button>
            )}
            {method !== 'sms' && (
              <Button variant="ghost" loading={sending} onClick={useSms}>
                Send a code by SMS instead ({challenge.maskedMobile})
              </Button>
            )}
            {method !== 'backup' && (
              <Button variant="ghost" onClick={() => change('backup')}>
                Use a backup code
              </Button>
            )}
          </>
        }
      >
        <Form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(code);
          }}
        >
          {error && <Alert tone="danger">{error}</Alert>}
          {method === 'backup' ? (
            <>
              <TextField label="Backup code" value={code} onChange={(e) => setCode(e.target.value.trim())} autoFocus autoComplete="off" helper={`${challenge.backupCodesLeft} codes left. Each works once.`} />
              {challenge.backupCodesLeft <= 2 && <Alert tone="warning">Only {challenge.backupCodesLeft} backup codes are left. Make new ones after you sign in.</Alert>}
            </>
          ) : (
            <OtpField label={label} value={code} onChange={setCode} onComplete={(v) => void submit(v)} error={!!error} disabled={isLoading} autoFocus />
          )}
          <Button type="submit" size="lg" fullWidth loading={isLoading} disabled={method === 'backup' ? code.length === 0 : code.length !== 6}>
            Verify
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
