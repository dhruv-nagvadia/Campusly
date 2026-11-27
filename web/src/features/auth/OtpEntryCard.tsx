import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { Alert, Button, Form, OtpField, useToast } from '@/components/ui';
import { formatCountdown } from '@/lib/format';
import { retryAfter } from '@/lib/forms';
import { useCountdown } from '@/lib/hooks';
import pages from './pages/pages.module.css';

interface OtpEntryCardProps {
  maskedMobile: string;
  /** Epoch ms when the code was sent, and seconds until Resend unlocks. */
  startedAt: number;
  resendAfterSec: number;
  /** Where "Change number" goes. */
  changeNumberTo: string;
  /** Check the code. Throw (the RTK `unwrap()` error) when it fails. */
  verify: (code: string) => Promise<void>;
  resend: () => Promise<unknown>;
  /** Too many wrong codes: the number is blocked for `retryAfterSec`. */
  onBlocked: (retryAfterSec: number) => void;
}

/**
 * "Enter the code" card shared by sign-in (flow 1, screen 2) and sign-up (flow 2).
 * Auto-submits when six digits are in; resend unlocks after the server's wait.
 */
export function OtpEntryCard({ maskedMobile, startedAt, resendAfterSec, changeNumberTo, verify, resend, onBlocked }: OtpEntryCardProps) {
  const toast = useToast();
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<{ message: string; cells: boolean } | null>(null);
  const wait = useCountdown(startedAt + resendAfterSec * 1000);

  const submit = async (code: string) => {
    if (code.length !== 6 || busy) return;
    setError(null);
    setBusy(true);
    try {
      await verify(code);
    } catch (e) {
      const c = errorCode(e);
      if (c === 'OTP_BLOCKED') {
        onBlocked(retryAfter(e) ?? 900);
        return;
      }
      setOtp('');
      setError({ message: errorMessage(e), cells: c === 'OTP_INVALID' });
    } finally {
      setBusy(false);
    }
  };

  const onResend = async () => {
    setResending(true);
    try {
      await resend();
      setOtp('');
      setError(null);
      toast('A new code was sent by SMS and WhatsApp');
    } catch (e) {
      setError({ message: errorMessage(e), cells: false });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthCard
      title="Enter the code"
      subtitle={
        <>
          We sent a 6-digit code to <strong>{maskedMobile}</strong>. <Link to={changeNumberTo}>Change number</Link>
        </>
      }
    >
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(otp);
        }}
      >
        {error && <Alert tone="danger">{error.message}</Alert>}
        <OtpField value={otp} onChange={setOtp} onComplete={(v) => void submit(v)} error={error?.cells} disabled={busy} autoFocus />
        <Button type="submit" size="lg" fullWidth loading={busy} disabled={otp.length !== 6}>
          Verify
        </Button>
      </Form>
      <div>
        {wait > 0 ? (
          <p className={pages.muted}>Resend OTP in {formatCountdown(wait)}</p>
        ) : (
          <Button variant="ghost" onClick={() => void onResend()} loading={resending}>
            Resend OTP
          </Button>
        )}
      </div>
    </AuthCard>
  );
}
