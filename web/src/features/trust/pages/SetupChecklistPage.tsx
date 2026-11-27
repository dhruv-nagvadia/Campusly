import { CheckCircle2, Circle, Lock, Plus } from 'lucide-react';
import { useGetChecklistQuery, useSkipMembersStepMutation } from '@/api/endpoints/trust';
import { errorMessage } from '@/api/dto/common';
import type { ChecklistStepDto } from '@/api/dto/trust';
import { SUPPORT_EMAIL } from '@/features/auth/pages/AccessPausedPage';
import { useGetTrustSetupQuery } from '@/api/endpoints/setup';
import { Badge, Button, ButtonLink, Card, PageHeader, ProgressBar, useToast } from '@/components/ui';
import { SchoolSetupCards, TrustCounts } from '@/features/setup/parts/SchoolSetupCards';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { TrialBadge } from '../parts/TrialBadge';
import { useTrust } from '../useTrust';
import setupStyles from '@/features/setup/setup.module.css';
import styles from '../trust.module.css';

/** Flow 3, screen 1: Setup checklist. Six steps; each row says why it matters and does the step. */
export function SetupChecklistPage() {
  useDocumentTitle('Setup checklist');
  const { trustName } = useTrust();
  const { data, isLoading, error, refetch } = useGetChecklistQuery();
  const schools = useGetTrustSetupQuery();

  return (
    <div className={styles.page}>
      <PageHeader
        title={`Set up ${trustName}`}
        subtitle="Follow the steps in order. Each school has its own checklist; steps unlock when the ones they depend on are done."
        actions={
          <>
            {data && <TrialBadge trial={data.trial} />}
            {schools.data?.can.newSchool && (
              <ButtonLink to="/schools/new/basics" iconLeft={<Plus size={16} aria-hidden="true" />}>
                New school
              </ButtonLink>
            )}
          </>
        }
      />
      <ReadOnlyBanner />
      {schools.data && <TrustCounts counts={schools.data.counts} />}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            <Card>
              <div className={styles.progress}>
                <div className={styles.progressRow}>
                  <strong>
                    {data.done} of {data.total} done
                  </strong>
                  {data.done === data.total && <Badge tone="success">All set</Badge>}
                </div>
                <ProgressBar value={data.done} max={data.total} label="Setup progress" tone={data.done === data.total ? 'success' : 'accent'} />
              </div>
            </Card>
            <Card padded={false}>
              <ol className={styles.steps}>
                {data.steps.map((step) => (
                  <StepRow key={step.key} step={step} />
                ))}
              </ol>
            </Card>
            <h2 className={setupStyles.sectionTitle}>Schools</h2>
            <QueryState loading={schools.isLoading} error={schools.error} retry={() => void schools.refetch()} lines={4}>
              {schools.data && <SchoolSetupCards data={schools.data} />}
            </QueryState>
            <p className={setupStyles.footnote}>Fees, students and admissions are added in Releases 2 and 3.</p>
            <Card title="Need help?">
              <p className={styles.muted}>Write to {SUPPORT_EMAIL} and we will help you finish the setup.</p>
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}

function StepRow({ step }: { step: ChecklistStepDto }) {
  const { caps } = useTrust();
  const toast = useToast();
  const [skip, { isLoading: skipping }] = useSkipMembersStepMutation();
  const done = step.status === 'done';
  const locked = step.status === 'locked';
  const Mark = done ? CheckCircle2 : locked ? Lock : Circle;

  const onSkip = async () => {
    try {
      await skip().unwrap();
      toast('Members step skipped. You can invite people any time.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    }
  };

  return (
    <li className={cn(styles.step, done && styles.stepDone)}>
      <span className={styles.stepMark}>
        <Mark size={22} aria-hidden="true" />
      </span>
      <div className={styles.stepText}>
        <span className={styles.stepTitle}>
          {step.title}
          <Badge tone={done ? 'success' : 'neutral'}>{done ? 'Done' : locked ? 'Locked' : 'To do'}</Badge>
        </span>
        <span className={styles.muted}>{locked && step.lockedReason ? step.lockedReason : step.why}</span>
      </div>
      <div className={styles.stepAction}>
        {locked ? (
          step.lockedAction ? (
            step.lockedAction.ownerOnly && !caps.ownerActions ? (
              <span className={styles.locked}>Only an Owner can do this first</span>
            ) : (
              <ButtonLink to={step.lockedAction.to} size="sm">
                {step.lockedAction.label}
              </ButtonLink>
            )
          ) : null
        ) : done || (caps.readOnly && !step.ownerOnly) ? (
          <ButtonLink to={step.to} variant="ghost" size="sm">
            View
          </ButtonLink>
        ) : step.ownerOnly && !caps.ownerActions ? (
          <span className={styles.locked}>Only an Owner can accept</span>
        ) : (
          <>
            {step.skippable && (
              <Button variant="ghost" size="sm" onClick={() => void onSkip()} loading={skipping}>
                Skip for now
              </Button>
            )}
            <ButtonLink to={step.to} size="sm">
              {step.buttonLabel}
            </ButtonLink>
          </>
        )}
      </div>
    </li>
  );
}
