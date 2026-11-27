import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ImportResultDto } from '@/api/dto/studentImport';
import { useGetImportStateQuery } from '@/api/endpoints/studentImport';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, PageHeader, Stepper } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { CheckStep } from '../parts/CheckStep';
import { MappingStep } from '../parts/MappingStep';
import { UploadStep } from '../parts/UploadStep';
import styles from '../studentImport.module.css';

const STEPS = ['Upload', 'Map columns', 'Check and fix', 'Import'];
type Step = 'upload' | 'map' | 'check' | 'done';
const INDEX: Record<Step, number> = { upload: 0, map: 1, check: 2, done: 4 };

/** Flow 9, screen 14: Bring existing students in. Nothing is saved until the whole file is clean. */
export function ImportWizardPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const [params] = useSearchParams();
  const state = useGetImportStateQuery({ schoolId });
  const [jobId, setJobId] = useState(params.get('draft') ?? '');
  const [step, setStep] = useState<Step>(params.get('draft') ? 'map' : 'upload');
  const [result, setResult] = useState<ImportResultDto | null>(null);
  useDocumentTitle('Import students');

  const studentsPath = `/schools/${schoolId}/students`;
  const name = state.data?.schoolName ?? '';
  const restart = () => {
    setJobId('');
    setResult(null);
    setStep('upload');
  };

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import students"
        subtitle={name}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Students', to: studentsPath }, { label: 'Import' }] : [{ label: 'Students', to: studentsPath }, { label: 'Import' }]}
        actions={
          <ButtonLink variant="secondary" to={`${studentsPath}/imports`}>
            Import history
          </ButtonLink>
        }
      />
      <QueryState loading={state.isLoading} error={state.error} retry={() => void state.refetch()} lines={6}>
        {state.data &&
          (state.data.readOnlyReason ? (
            <Alert tone="info">{state.data.readOnlyReason}</Alert>
          ) : (
            <>
              <Stepper steps={STEPS} current={INDEX[step]} />
              {step === 'upload' && (
                <UploadStep
                  schoolId={schoolId}
                  state={state.data}
                  onDraft={(id) => {
                    setJobId(id);
                    setStep('map');
                  }}
                />
              )}
              {step === 'map' && jobId && <MappingStep schoolId={schoolId} jobId={jobId} onNext={() => setStep('check')} onGone={restart} />}
              {step === 'check' && jobId && (
                <CheckStep
                  schoolId={schoolId}
                  jobId={jobId}
                  onBack={() => setStep('map')}
                  onGone={restart}
                  onDone={(r) => {
                    setResult(r);
                    setStep('done');
                  }}
                />
              )}
              {step === 'done' && result && (
                <Card>
                  <div className={styles.stack}>
                    <Alert tone="success" title="Import finished">
                      <span className={styles.inline}>
                        <CheckCircle2 size={16} aria-hidden="true" />
                        {result.message}
                      </span>
                    </Alert>
                    <p className={styles.small}>
                      Job {result.jobId} · {result.fileName}. You can roll it back from Import history for 24 hours if the file was wrong.
                    </p>
                    <div className={styles.pageActions}>
                      <Button variant="secondary" onClick={restart}>
                        Import another file
                      </Button>
                      <ButtonLink variant="secondary" to={`${studentsPath}/imports`}>
                        Import history
                      </ButtonLink>
                      <ButtonLink to={studentsPath}>Go to Students</ButtonLink>
                    </div>
                  </div>
                </Card>
              )}
            </>
          ))}
      </QueryState>
    </div>
  );
}
