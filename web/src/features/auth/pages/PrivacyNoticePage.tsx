import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAcceptPrivacyNoticeMutation, useSignOutMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { AuthCard } from '@/components/layout/AuthCard';
import { Alert, Badge, Button, ButtonLink } from '@/components/ui';
import { selectSession } from '@/features/session/sessionSlice';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { nextAuthPath } from '../nextStep';
import pages from './pages.module.css';
import { DEMO_TOOLS } from '@/dev/enabled';

const SECTIONS = [
  ['What we collect', 'Your name, mobile number and the school records your role needs, such as attendance, marks and fees.'],
  ['Why we use it', 'To run school work: attendance, fees, results, transport and messages from the school.'],
  ['Who sees it', 'Your school, and Campusly as the service provider that runs the app for the school. We never sell your data.'],
  ['How long we keep it', 'While you are linked to the school, and after that only as long as school record rules require.'],
  ['Your rights', 'See, correct or erase your data, withdraw consent, name someone to act for you, and raise a complaint.'],
] as const;

const NOTICE_VERSION = '1.0';
const NOTICE_DATE = '2026-10-09';
const GRIEVANCE = 'privacy@demo-school.example';

/**
 * Flow 1, screen 17: Privacy notice. Shown on first sign-in and whenever the version changes.
 * Anyone (also signed out) can read it from the footer link; only a person who must accept sees buttons.
 */
export function PrivacyNoticePage() {
  useDocumentTitle('Privacy notice');
  const navigate = useNavigate();
  const session = useAppSelector(selectSession);
  const [accept, { isLoading }] = useAcceptPrivacyNoticeMutation();
  const [signOut, { isLoading: signingOut }] = useSignOutMutation();
  const [error, setError] = useState<string | null>(null);

  const notice = session?.privacyNotice;
  const mustAccept = !!notice && notice.acceptedVersion !== notice.currentVersion;
  const updated = !!notice && notice.acceptedVersion !== null && mustAccept;
  const version = notice?.currentVersion ?? NOTICE_VERSION;
  const date = notice?.updatedOn ?? NOTICE_DATE;

  const onAccept = async () => {
    setError(null);
    try {
      const next = await accept({ version }).unwrap();
      navigate(nextAuthPath(next), { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <AuthLayout>
      <AuthCard title="Privacy notice" subtitle="How Campusly handles your personal data.">
        <div className={pages.stack}>
          <div className={pages.row}>
            {!DEMO_TOOLS && <Badge tone="warning">Draft: legal review pending</Badge>}
            <span className={pages.muted}>
              Version {version} · {formatDate(date)}
            </span>
          </div>
          {updated && <Alert tone="info">We updated our privacy notice on {formatDate(date)}. Please read and agree to continue.</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          <div className={pages.sections} tabIndex={0} role="region" aria-label="Privacy notice text">
            {SECTIONS.map(([title, text]) => (
              <section key={title}>
                <h2>{title}</h2>
                <p>{text}</p>
              </section>
            ))}
          </div>
          <p className={pages.meta}>Grievance officer: {GRIEVANCE}</p>
          {mustAccept ? (
            <div className={pages.stack}>
              <Button size="lg" fullWidth loading={isLoading} onClick={onAccept}>
                I agree
              </Button>
              <Button
                variant="ghost"
                loading={signingOut}
                onClick={async () => {
                  await signOut().unwrap().catch(() => undefined);
                  navigate('/sign-in', { replace: true });
                }}
              >
                Sign out
              </Button>
            </div>
          ) : (
            <ButtonLink variant="secondary" to={session ? nextAuthPath(session) : '/sign-in'}>
              {session ? 'Back to the app' : 'Back to sign in'}
            </ButtonLink>
          )}
        </div>
      </AuthCard>
    </AuthLayout>
  );
}
