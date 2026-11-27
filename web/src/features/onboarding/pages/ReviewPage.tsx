import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import { useCheckTrialQuery, useCreateOrganizationMutation, useSaveDraftMutation } from '@/api/endpoints/onboarding';
import { useAppSelector } from '@/app/hooks';
import { WizardLayout } from '@/components/layout/WizardLayout';
import { Alert, Card, Checkbox, Form } from '@/components/ui';
import { formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { onboardingDataSchema } from '@/lib/validation';
import { STEP_PATHS } from '../useWizard';
import { WizardActions } from '@/components/layout/WizardActions';
import styles from '../onboarding.module.css';

function Edit({ to }: { to: string }) {
  return <Link to={to}>Edit</Link>;
}

/** Flow 2, screen 7: Review and start. Creating the organization is one action; nothing exists before it. */
export function ReviewPage() {
  useDocumentTitle('Review and start');
  const navigate = useNavigate();
  const { data, mobile, maskedMobile } = useAppSelector((s) => s.onboarding);
  const [create, { isLoading: creating }] = useCreateOrganizationMutation();
  const [saveDraft] = useSaveDraftMutation();
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = onboardingDataSchema.safeParse(data);
  const trialCheck = useCheckTrialQuery(parsed.success ? parsed.data.pan : '', { skip: !parsed.success });
  const trial = trialCheck.data?.eligible !== false;
  const trialDays = trialCheck.data?.trialDays ?? 14;

  if (!parsed.success) {
    const missingStep = STEP_PATHS.find((_, i) => parsed.error.issues.some((issue) => stepOf(String(issue.path[0])) === i)) ?? STEP_PATHS[0];
    return (
      <WizardLayout step={2} title="Review and start" who={maskedMobile && <>Verified {maskedMobile}</>}>
        <Alert tone="warning" action={<Link to={missingStep}>Fix it</Link>}>
          Some details are missing or need a fix before we can create your workspace.
        </Alert>
      </WizardLayout>
    );
  }

  const d = parsed.data;
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) return;
    setError(null);
    try {
      await create({ data: d, acceptedTerms: true }).unwrap();
      navigate('/start/welcome', { replace: true });
    } catch (err) {
      const code = errorCode(err);
      if (code === 'EMAIL_IN_USE') {
        setError(errorMessage(err));
        void saveDraft({ step: 2, data: d });
      } else if (code === 'HAS_WORKSPACE') {
        setError(`${errorMessage(err)} Sign in instead.`);
      } else if (code === 'NETWORK_ERROR' || code === 'SERVER_ERROR') {
        setError('We could not create the organization. Nothing was saved. Try again.');
      } else {
        setError(errorMessage(err));
      }
    }
  };

  return (
    <WizardLayout step={2} title="Review and start" subtitle="Check everything. You can edit any part." who={maskedMobile && <>Verified {maskedMobile}</>}>
      <Form onSubmit={(e) => void onSubmit(e)}>
        {error && <Alert tone="danger">{error}</Alert>}

        <Card title="Trust" actions={<Edit to={STEP_PATHS[0]} />}>
          <dl className={styles.reviewList}>
            <dt>Name</dt>
            <dd>{d.trustName}</dd>
            <dt>City</dt>
            <dd>{d.city}</dd>
            <dt>PAN</dt>
            <dd>{d.pan}</dd>
          </dl>
        </Card>

        <Card title="Owner" actions={<Edit to={STEP_PATHS[1]} />}>
          <dl className={styles.reviewList}>
            <dt>Name</dt>
            <dd>{d.ownerName}</dd>
            <dt>Mobile</dt>
            <dd>{mobile ? `+91 ${formatMobile(mobile)}` : maskedMobile}</dd>
            <dt>Email</dt>
            <dd>{d.ownerEmail}</dd>
          </dl>
        </Card>

        <Card title="Plan and free trial">
          <p>
            {trial
              ? `You get a ${trialDays} day free trial. It starts when your first school goes Live. You choose a plan and pay when you add a school; every school is paid for separately.`
              : 'The free trial for this PAN was already used. You choose a plan and pay when you add each school.'}
          </p>
        </Card>

        <Checkbox
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          label={
            <>
              I agree to the Terms of use and the{' '}
              <Link to="/privacy-notice" target="_blank" rel="noreferrer">
                Privacy notice
              </Link>
            </>
          }
          helper="Needed to create your workspace."
        />
        <WizardActions backTo={STEP_PATHS[1]} nextLabel="Create my workspace" nextLoading={creating} nextDisabled={!agreed} />
        {creating && <p className={styles.muted}>Setting up your workspace...</p>}
      </Form>
    </WizardLayout>
  );
}

/** Which wizard page owns a field. */
function stepOf(field: string): number {
  if (['trustName', 'city', 'pan'].includes(field)) return 0;
  return 1;
}
