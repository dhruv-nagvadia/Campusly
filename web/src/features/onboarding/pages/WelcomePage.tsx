import { CheckCircle2 } from 'lucide-react';
import { useAppSelector } from '@/app/hooks';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { AuthCard } from '@/components/layout/AuthCard';
import { ButtonLink } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../onboarding.module.css';

const NEXT = ['Add your Trust profile', 'Upload your Trust documents', 'Add your first school and choose its plan'];

/** Flow 2, screen 8: Welcome. Hands over to flow 3 (Trust setup). */
export function WelcomePage() {
  useDocumentTitle('Your workspace is ready');
  const workspace = useAppSelector(selectActiveWorkspace);
  const created = useAppSelector((s) => s.onboarding.created);

  return (
    <AuthLayout>
      <AuthCard title="Your workspace is ready" subtitle={workspace?.organization.name}>
        {created?.trialAvailable && (
          <p>
            <CheckCircle2 size={18} aria-hidden="true" className={styles.inlineIcon} /> Your {created.trialDays} day free trial starts when your first school goes Live.
          </p>
        )}
        <ol className={styles.steps}>
          {NEXT.map((text, i) => (
            <li key={text}>
              <span className={styles.stepNo}>{i + 1}</span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
        <ButtonLink to="/trust/setup" size="lg" fullWidth>
          Continue setup
        </ButtonLink>
      </AuthCard>
    </AuthLayout>
  );
}
