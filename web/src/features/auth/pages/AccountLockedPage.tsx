import { Lock } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { ButtonLink, EmptyState } from '@/components/ui';
import { formatCountdown } from '@/lib/format';
import { useCountdown, useDocumentTitle } from '@/lib/hooks';
import { SUPPORT_EMAIL } from './AccessPausedPage';
import pages from './pages.module.css';

const DEFAULT_LOCK_SEC = 15 * 60;

/** Flow 1, screen 9: too many wrong attempts. Unlocks by itself; OTP sign-in is the way back. */
export function AccountLockedPage() {
  useDocumentTitle('Account locked');
  const params = useSearchParams()[0];
  const type = params.get('type') === 'otp' ? 'otp' : 'email';
  const retry = Number(params.get('retry'));
  const [endAt] = useState(() => Date.now() + (retry > 0 ? retry : DEFAULT_LOCK_SEC) * 1000);
  const left = useCountdown(endAt);

  return (
    <AuthLayout>
      <EmptyState
        icon={Lock}
        tone="danger"
        title="Account locked"
        actions={
          <>
            <ButtonLink to={type === 'otp' ? '/sign-in/email' : '/sign-in'}>{type === 'otp' ? 'Sign in with email' : 'Use OTP sign-in'}</ButtonLink>
            <ButtonLink variant="secondary" to={left > 0 ? '/account-locked' : type === 'otp' ? '/sign-in' : '/sign-in/email'}>
              {left > 0 ? 'Wait for unlock' : 'Try again'}
            </ButtonLink>
          </>
        }
      >
        <p>Too many attempts. Try again in 15 minutes or use OTP sign-in.</p>
        <p className={pages.muted}>{left > 0 ? `Unlocks in ${formatCountdown(left)}` : 'The lock is over. You can try again now.'}</p>
        <p className={pages.muted}>Need help? Write to {SUPPORT_EMAIL}</p>
      </EmptyState>
    </AuthLayout>
  );
}
