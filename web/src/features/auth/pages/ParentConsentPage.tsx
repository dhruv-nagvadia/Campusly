import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useDeclineParentConsentMutation, useGiveParentConsentMutation, useSignOutMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Badge, Button, EmptyState, Switch, useToast } from '@/components/ui';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import { nextAuthPath, PATHS } from '../nextStep';
import pages from './pages.module.css';
import { DEMO_TOOLS } from '@/dev/enabled';

const REQUIRED = 'school_records';

const PURPOSES = [
  { key: REQUIRED, label: 'School records of your child', helper: 'Attendance, marks, fees and notes. Needed to use the app.' },
  { key: 'aadhaar', label: 'Aadhaar number', helper: 'Optional. Used only where a government form asks for it.' },
  { key: 'photos_videos', label: 'Photos and videos', helper: 'Optional. School events and class activities.' },
  { key: 'whatsapp_updates', label: 'WhatsApp updates', helper: 'Optional. Fee reminders and circulars on WhatsApp.' },
  { key: 'apaar_id', label: 'APAAR ID', helper: 'Optional. Your child’s national academic ID.' },
] as const;

/** Flow 1, screen 13: Parent consent. Every switch starts Off; the required purpose must be turned on. */
export function ParentConsentPage() {
  useDocumentTitle('Your consent');
  const navigate = useNavigate();
  const toast = useToast();
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);
  const [give, { isLoading }] = useGiveParentConsentMutation();
  const [decline, { isLoading: declining }] = useDeclineParentConsentMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [missing, setMissing] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!session) return <Navigate to={PATHS.signIn} replace />;
  if (workspace && workspace.kind !== 'parent') return <Navigate to={nextAuthPath(session)} replace />;

  const school = workspace?.school?.name ?? 'your school';

  const doSignOut = async () => {
    await signOut().unwrap().catch(() => undefined);
    navigate(PATHS.signIn, { replace: true });
  };

  const onAccept = async () => {
    setError(null);
    if (!on[REQUIRED]) {
      setMissing(true);
      return;
    }
    setMissing(false);
    try {
      const next = await give({ purposes: PURPOSES.filter((p) => on[p.key]).map((p) => p.key) }).unwrap();
      toast('Your choices are saved');
      navigate(nextAuthPath(next), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const onDecline = async () => {
    setError(null);
    try {
      await decline().unwrap();
      setDeclined(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  if (declined) {
    return (
      <AuthLayout>
        <EmptyState
          tone="warning"
          title="You declined consent"
          actions={
            <>
              <Button onClick={() => setDeclined(false)}>Review my choices</Button>
              <Button variant="secondary" loading={signingOut} onClick={doSignOut}>
                Sign out
              </Button>
            </>
          }
        >
          Without consent for school records you can’t use the parent app. Your child’s records stay with {school}. You can agree any time by signing in again.
        </EmptyState>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthCard title="Your consent" subtitle={`${school} needs your permission to use your child’s data. You can change this later.`}>
        <div className={pages.stack}>
          <div className={pages.row}>
            {!DEMO_TOOLS && <Badge tone="warning">Draft: legal review pending</Badge>}
            <Link to="/privacy-notice">Read the privacy notice</Link>
          </div>
          {missing && <Alert tone="danger">Turn on School records of your child to use the app. The other choices are up to you.</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          <div className={pages.consentList}>
            {PURPOSES.map((p) => (
              <div key={p.key} className={pages.consentItem}>
                <Switch label={p.label} helper={p.helper} checked={!!on[p.key]} onChange={(e) => setOn((s) => ({ ...s, [p.key]: e.target.checked }))} />
              </div>
            ))}
          </div>
          <Button size="lg" fullWidth loading={isLoading} onClick={onAccept}>
            Accept and continue
          </Button>
          <Button variant="ghost" loading={declining} onClick={onDecline}>
            Decline
          </Button>
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
