import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useForgotPasswordMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, EmptyState, useToast } from '@/components/ui';
import { formatCountdown } from '@/lib/format';
import { useCountdown, useDocumentTitle } from '@/lib/hooks';
import pages from './pages.module.css';

const RESEND_AFTER_MS = 30_000;

/** Flow 1, screen 7: Check your email. The link is valid for 30 minutes. */
export function ResetLinkSentPage() {
  useDocumentTitle('Check your email');
  const toast = useToast();
  const email = (useLocation().state as { email?: string } | null)?.email;
  const [resend, { isLoading }] = useForgotPasswordMutation();
  const [endAt, setEndAt] = useState(() => Date.now() + RESEND_AFTER_MS);
  const [error, setError] = useState<string | null>(null);
  const wait = useCountdown(endAt);

  if (!email) return <Navigate to="/forgot-password" replace />;

  const onResend = async () => {
    setError(null);
    try {
      await resend({ email }).unwrap();
      setEndAt(Date.now() + RESEND_AFTER_MS);
      toast('We sent the link again');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthLayout>
      <EmptyState
        icon={MailCheck}
        title="Check your email"
        actions={
          <>
            {wait > 0 ? (
              <span className={pages.muted}>Resend link in {formatCountdown(wait)}</span>
            ) : (
              <Button variant="secondary" onClick={onResend} loading={isLoading}>
                Resend link
              </Button>
            )}
            <Link to="/sign-in/email">Back to sign in</Link>
          </>
        }
      >
        <p>If this email has an account, we sent a link to set a new password. The link works for 30 minutes.</p>
        <p>
          <strong>{email}</strong>
        </p>
        {error && <Alert tone="danger">{error}</Alert>}
      </EmptyState>
    </AuthLayout>
  );
}
