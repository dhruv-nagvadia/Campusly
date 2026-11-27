import type { ReactNode } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { NewSchoolDefaultsDto } from '@/api/dto/school';
import { useGetNewSchoolDefaultsQuery } from '@/api/endpoints/schools';
import { WizardLayout } from '@/components/layout/WizardLayout';
import { Alert, ButtonLink, Skeleton } from '@/components/ui';
import styles from '../schools.module.css';

export const NEW_SCHOOL_STEPS = ['Basics', 'School profile', 'Identifiers', 'Plan', 'Review and pay'];
export const NEW_SCHOOL_PATHS = ['/schools/new/basics', '/schools/new/profile', '/schools/new/identifiers', '/schools/new/plan', '/schools/new/review'] as const;

interface NewSchoolFrameProps {
  /** Zero-based step. */
  step: number;
  title: string;
  subtitle: string;
  children: (defaults: NewSchoolDefaultsDto) => ReactNode;
}

/**
 * The page around every New school step: logo header, stepper and card with no sidebar (rule 8).
 * It asks the server first whether this person may add a school now, and says why not when they may not.
 */
export function NewSchoolFrame({ step, title, subtitle, children }: NewSchoolFrameProps) {
  const { data, isLoading, error } = useGetNewSchoolDefaultsQuery();
  const code = error ? errorCode(error) : undefined;

  return (
    <WizardLayout steps={NEW_SCHOOL_STEPS} homeTo="/schools" step={step} title={title} subtitle={subtitle} who={data?.trustName}>
      {isLoading && <Skeleton lines={5} />}
      {error && (
        <div className={styles.stack}>
          <Alert tone="danger">
            {code === 'READ_ONLY' || code === 'NOT_ALLOWED' ? 'Only an Owner or Full access can add schools.' : errorMessage(error)}
          </Alert>
          <div className={styles.inline}>
            <ButtonLink to="/schools" variant="secondary">
              Back to schools
            </ButtonLink>
          </div>
        </div>
      )}
      {data && children(data)}
    </WizardLayout>
  );
}
