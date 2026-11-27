import { Copy, Download, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useConsoleSetupCompleteMutation, useConsoleSetupStartMutation, useConsoleSetupVerifyMutation } from '@/api/endpoints/auth';
import type { AuthenticatorSetupDto } from '@/api/dto/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Checkbox, Form, OtpField, Spinner, Stepper, useToast } from '@/components/ui';
import { groupCode } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { nextAuthPath } from '../auth/nextStep';
import pages from '../auth/pages/pages.module.css';

const STEPS = ['Scan', 'Verify', 'Backup codes'];

/**
 * Flow 1, screen 19: first-time authenticator setup. The QR image is a placeholder in the demo; the key
 * below it is real and works in any authenticator app (the mock server checks the same TOTP rules).
 */
export function ConsoleSetupPage() {
  useDocumentTitle('Set up authenticator');
  const navigate = useNavigate();
  const toast = useToast();
  const challenge = useAppSelector((s) => s.authFlow.console);
  const [start] = useConsoleSetupStartMutation();
  const [verify, { isLoading: verifying }] = useConsoleSetupVerifyMutation();
  const [complete, { isLoading: finishing }] = useConsoleSetupCompleteMutation();
  const [setup, setSetup] = useState<AuthenticatorSetupDto | null>(null);
  const [step, setStep] = useState(0);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const challengeId = challenge?.challengeId;
  useEffect(() => {
    if (!challengeId) return;
    let alive = true;
    start({ challengeId })
      .unwrap()
      .then((res) => alive && setSetup(res))
      .catch((e: unknown) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [challengeId, start]);

  if (!challenge) return <Navigate to="/console/sign-in" replace />;

  const onVerify = async (value: string) => {
    if (verifying || value.length !== 6) return;
    setError(null);
    try {
      const res = await verify({ challengeId: challenge.challengeId, code: value }).unwrap();
      setCodes(res.backupCodes);
      setStep(2);
    } catch (e) {
      setCode('');
      setError(errorMessage(e));
    }
  };

  const onFinish = async () => {
    setError(null);
    try {
      const res = await complete({ challengeId: challenge.challengeId }).unwrap();
      navigate(nextAuthPath(res.session), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(codes.join('\n'));
      toast('Backup codes copied');
    } catch {
      toast('Could not copy. Select the codes and copy them by hand.', 'warning');
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([`Campusly console backup codes\n\n${codes.join('\n')}\n`], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'campusly-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AuthLayout variant="console">
      <AuthCard title="Set up your authenticator" subtitle="Console sign-in needs a code from an authenticator app every time.">
        <Stepper steps={STEPS} current={step} />
        {error && <Alert tone="danger">{error}</Alert>}

        {step === 0 && (
          <div className={pages.stack}>
            <p>Scan this code with Google Authenticator, Microsoft Authenticator or any similar app.</p>
            <div className={pages.qr} role="img" aria-label="QR code placeholder">
              <QrCode size={64} aria-hidden="true" />
            </div>
            {setup ? (
              <>
                <p className={pages.muted}>Can’t scan? Enter this key in the app:</p>
                <div className={pages.secret}>{groupCode(setup.secret)}</div>
                <Button size="lg" fullWidth onClick={() => setStep(1)}>
                  I added it, next
                </Button>
              </>
            ) : (
              !error && <Spinner label="Preparing your key" />
            )}
          </div>
        )}

        {step === 1 && (
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              void onVerify(code);
            }}
          >
            <p>Enter the 6-digit code now shown in your app.</p>
            <OtpField label="Code from your authenticator app" value={code} onChange={setCode} onComplete={(v) => void onVerify(v)} error={!!error} disabled={verifying} autoFocus />
            <Button type="submit" size="lg" fullWidth loading={verifying} disabled={code.length !== 6}>
              Verify
            </Button>
            <Button variant="ghost" onClick={() => setStep(0)}>
              Back
            </Button>
          </Form>
        )}

        {step === 2 && (
          <div className={pages.stack}>
            <p>Save these codes somewhere safe. Each one works once.</p>
            <ul className={pages.codes}>
              {codes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <div className={pages.row}>
              <Button variant="secondary" iconLeft={<Download size={16} />} onClick={download}>
                Download
              </Button>
              <Button variant="secondary" iconLeft={<Copy size={16} />} onClick={() => void copy()}>
                Copy
              </Button>
            </div>
            <Checkbox label="I saved my backup codes" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <Button size="lg" fullWidth disabled={!saved} loading={finishing} onClick={onFinish}>
              Finish setup
            </Button>
          </div>
        )}
      </AuthCard>
    </AuthLayout>
  );
}
