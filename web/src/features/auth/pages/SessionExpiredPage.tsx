import { Clock } from 'lucide-react';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { ButtonLink, EmptyState } from '@/components/ui';
import type { EndedReason } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import pages from './pages.module.css';

const REASON: Record<EndedReason, string> = {
  idle: 'You were away for a long time, so we signed you out to keep your account safe.',
  signed_out: 'This device was signed out from the Devices page.',
  everywhere: 'You chose to sign out on every device.',
  admin: 'Your organization ended this session.',
};

/** Flow 1, screen 12: Session expired or ended. */
export function SessionExpiredPage() {
  useDocumentTitle('Signed out');
  const reason = useAppSelector((s) => s.session.endedReason);
  return (
    <AuthLayout>
      <EmptyState icon={Clock} tone="warning" title="You were signed out" actions={<ButtonLink to="/sign-in">Sign in again</ButtonLink>}>
        <p>You were signed out. Sign in again to continue.</p>
        {reason && <p className={pages.muted}>{REASON[reason]}</p>}
      </EmptyState>
    </AuthLayout>
  );
}
