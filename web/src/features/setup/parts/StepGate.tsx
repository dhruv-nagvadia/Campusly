import { Lock } from 'lucide-react';
import { Outlet, useParams } from 'react-router-dom';
import type { SetupStepDto } from '@/api/dto/setup';
import { useGetSchoolSetupQuery } from '@/api/endpoints/setup';
import { Card, ButtonLink, EmptyState, PageHeader, Skeleton } from '@/components/ui';
import { SETUP_STEP_PATHS, type SetupStepKey } from '@/domain/setup';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../setup.module.css';

/**
 * Flow 8, screen 5. Wraps the routes of one setup step. While the step is locked and has no data, the
 * screen is replaced by "<Step> is locked" with what to finish first. Data already entered is never hidden.
 * If the checklist cannot be read, the step opens as usual: the gate is a guide, the server still decides.
 */
export function StepGate({ step }: { step: SetupStepKey }) {
  const { schoolId = '' } = useParams();
  const { data, isLoading } = useGetSchoolSetupQuery(schoolId);
  if (isLoading) return <Skeleton lines={5} />;
  const row = data?.steps.find((s) => s.key === step);
  if (row && row.status === 'locked' && !row.hasData) return <LockedStepPage step={row} schoolId={schoolId} />;
  return <Outlet />;
}

function sentence(needs: SetupStepDto['needs']): string {
  const names = needs.map((n) => n.title);
  const list = names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Finish ${list} first.`;
}

/** The locked step screen: names the steps to finish first and opens each one. It never offers the work itself. */
export function LockedStepPage({ step, schoolId }: { step: SetupStepDto; schoolId: string }) {
  useDocumentTitle(`${step.title} is locked`);
  const unmet = step.needs.filter((n) => n.status !== 'done');
  return (
    <div className={styles.page}>
      <PageHeader title={step.title} subtitle={`Step ${step.number} of 10`} />
      <Card>
        <EmptyState
          icon={Lock}
          tone="warning"
          title={`${step.title} is locked`}
          actions={
            <ul className={styles.needList}>
              {unmet.map((n) => (
                <li key={n.key} className={styles.needRow}>
                  <span>
                    {n.title} <span className={styles.muted}>{n.status === 'locked' ? '(locked)' : '(not done)'}</span>
                  </span>
                  <ButtonLink to={`/schools/${schoolId}${SETUP_STEP_PATHS[n.key]}`} size="sm" variant="secondary" aria-label={`Open ${n.title}`}>
                    Open
                  </ButtonLink>
                </li>
              ))}
              <li className={styles.needRow}>
                <ButtonLink to={`/schools/${schoolId}/setup`} variant="ghost" size="sm">
                  Back to the checklist
                </ButtonLink>
              </li>
            </ul>
          }
        >
          {sentence(unmet)}
        </EmptyState>
      </Card>
    </div>
  );
}
