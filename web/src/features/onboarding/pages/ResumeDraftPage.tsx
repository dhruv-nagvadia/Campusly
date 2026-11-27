import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useDeleteDraftMutation } from '@/api/endpoints/onboarding';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { WIZARD_STEPS } from '@/components/layout/WizardLayout';
import { Alert, Button, Modal } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { draftExpiredSeen } from '../onboardingSlice';
import { STEP_PATHS } from '../useWizard';
import styles from '../onboarding.module.css';

/** Flow 2, screen 2: Resume your setup. A saved draft belongs to the verified number and is kept for 1 year. */
export function ResumeDraftPage() {
  useDocumentTitle('Welcome back');
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { draft, draftExpired, data } = useAppSelector((s) => s.onboarding);
  const [deleteDraft, { isLoading: deleting }] = useDeleteDraftMutation();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startAgain = async () => {
    setError(null);
    try {
      await deleteDraft().unwrap();
      setConfirming(false);
      navigate(STEP_PATHS[0], { replace: true });
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  // The draft was older than a year and was removed when the number was verified.
  if (!draft) {
    return (
      <AuthLayout>
        <AuthCard title="Welcome back">
          {draftExpired && <Alert tone="info">Your saved setup was removed after 1 year. Start again to set up your Trust.</Alert>}
          <Button
            size="lg"
            fullWidth
            onClick={() => {
              dispatch(draftExpiredSeen());
              navigate(STEP_PATHS[0], { replace: true });
            }}
          >
            Start setup
          </Button>
        </AuthCard>
      </AuthLayout>
    );
  }

  const stepIndex = Math.min(Math.max(draft.step, 1), STEP_PATHS.length) - 1;
  const stepName = WIZARD_STEPS[stepIndex] ?? WIZARD_STEPS[0];

  return (
    <AuthLayout>
      <AuthCard title="Welcome back" subtitle="Your Trust setup is saved. Continue where you left.">
        <div className={styles.draftCard}>
          <strong>{data.trustName ? data.trustName : 'Trust name not entered yet'}</strong>
          <span className={styles.muted}>
            You reached step {stepIndex + 1} of {STEP_PATHS.length}: {stepName}
          </span>
          <span className={styles.muted}>Saved on {formatDate(draft.savedAt)}</span>
          <span className={styles.muted}>Kept until {formatDate(draft.keepUntil)}</span>
        </div>
        <Button size="lg" fullWidth onClick={() => navigate(STEP_PATHS[stepIndex] ?? STEP_PATHS[0], { replace: true })}>
          Continue setup
        </Button>
        <Button variant="ghost" fullWidth onClick={() => setConfirming(true)}>
          Start again
        </Button>
      </AuthCard>
      <Modal
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Start again?"
        description="What you entered will be deleted."
        locked={deleting}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting}>
              Keep my setup
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void startAgain()}>
              Delete and start again
            </Button>
          </>
        }
      >
        {error && <Alert tone="danger">{error}</Alert>}
      </Modal>
    </AuthLayout>
  );
}
