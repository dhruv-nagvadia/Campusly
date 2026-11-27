import { Navigate } from 'react-router-dom';
import { useSignOutMutation } from '@/api/endpoints/auth';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { AuthCard } from '@/components/layout/AuthCard';
import { Alert, Button, ButtonLink } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../onboarding.module.css';

/**
 * Flow 2, screen 14: this school's subscription has ended. Payment is per school (docs/reference/billing-model.md),
 * so only the school workspace is blocked; an Owner pays from the Trust workspace (Subscription and billing).
 * Sign-in and this screen stay. After payment everything continues as it was.
 */
export function PaymentNeededPage() {
  useDocumentTitle('Subscription has ended');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();

  if (!workspace) return <Navigate to="/workspaces" replace />;
  if (!workspace.billingBlock) return <Navigate to="/home" replace />;

  const school = workspace.school?.name ?? 'This school';
  return (
    <AuthLayout>
      <AuthCard title={`${school} is on hold`} subtitle={workspace.organization.name}>
        <Alert tone="warning">
          The subscription for {school} ended. Your data is kept until {formatDate(workspace.billingBlock.dataKeptUntil)}. After payment, everything continues as it was.
        </Alert>
        <div className={styles.stack}>
          <p>Ask an Owner of {workspace.organization.name} to pay for this school from Subscription and billing.</p>
          <ButtonLink to="/workspaces" variant="secondary" fullWidth>
            Choose another workspace
          </ButtonLink>
        </div>
        <Button variant="ghost" loading={signingOut} onClick={() => void signOut()}>
          Sign out
        </Button>
      </AuthCard>
    </AuthLayout>
  );
}
