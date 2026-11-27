import { ClipboardCheck, Copy, ListChecks } from 'lucide-react';
import { useState } from 'react';
import type { SetupDto } from '@/api/dto/setup';
import { useGetSchoolSetupQuery } from '@/api/endpoints/setup';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, PageHeader, ProgressBar } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { CopySetupModal } from '../parts/CopySetupModal';
import { StepRow } from '../parts/StepRow';
import { StructureCheckModal } from '../parts/StructureCheckModal';
import styles from '../setup.module.css';

/** Flow 8, screen 2: the ten steps of one school, each with its live fact, its lock and the next step. */
export function BranchChecklistPage() {
  useDocumentTitle('Branch setup checklist');
  const { schoolId } = useSchoolArea();
  const { data, isLoading, error, refetch } = useGetSchoolSetupQuery(schoolId);
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Checklist data={data} />}
      </QueryState>
    </div>
  );
}

export function StateBadge({ state }: { state: SetupDto['state'] }) {
  if (state === 'ready') return <Badge tone="success">Structure ready</Badge>;
  if (state === 'attention') return <Badge tone="warning">Needs attention</Badge>;
  return <Badge tone="neutral">Setting up</Badge>;
}

function Checklist({ data }: { data: SetupDto }) {
  const { isTrust } = useSchoolArea();
  const [checking, setChecking] = useState(false);
  const [copying, setCopying] = useState(false);

  return (
    <>
      <PageHeader
        title="Branch setup checklist"
        subtitle={data.schoolName}
        breadcrumb={isTrust ? [{ label: 'Setup', to: '/trust/setup' }, { label: data.schoolName }] : undefined}
        actions={
          <>
            {data.next && (
              <ButtonLink to={data.next.to} iconLeft={<ListChecks size={16} aria-hidden="true" />}>
                Continue: {data.next.title}
              </ButtonLink>
            )}
            {data.can.check && (
              <Button variant="secondary" iconLeft={<ClipboardCheck size={16} aria-hidden="true" />} onClick={() => setChecking(true)}>
                Check structure
              </Button>
            )}
            {data.can.copy && (
              <Button variant="secondary" iconLeft={<Copy size={16} aria-hidden="true" />} onClick={() => setCopying(true)}>
                Copy setup
              </Button>
            )}
          </>
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.state === 'attention' && data.attentionStep && (
        <Alert tone="warning" title="Needs attention">
          {data.attentionStep} is no longer complete.
        </Alert>
      )}
      {data.state === 'ready' && data.readyAt && <Alert tone="success">Structure ready on {formatDate(data.readyAt)}.</Alert>}

      <Card>
        <div className={styles.progress}>
          <div className={styles.progressRow}>
            <strong>
              {data.done} of {data.total} steps done. Steps unlock in order.
            </strong>
            <span className={styles.badges}>
              <StateBadge state={data.state} />
              <span className={styles.muted}>{data.percent}%</span>
            </span>
          </div>
          <ProgressBar value={data.done} max={data.total} label="Setup progress" tone={data.done === data.total ? 'success' : 'accent'} />
        </div>
      </Card>

      <Card padded={false}>
        <ol className={styles.steps} aria-label="Setup steps">
          {data.steps.map((step) => (
            <StepRow key={step.key} step={step} isNext={data.next?.key === step.key} />
          ))}
        </ol>
      </Card>

      <StructureCheckModal open={checking} onClose={() => setChecking(false)} schoolId={data.schoolId} schoolName={data.schoolName} />
      <CopySetupModal open={copying} onClose={() => setCopying(false)} schoolId={data.schoolId} schoolName={data.schoolName} />
    </>
  );
}
