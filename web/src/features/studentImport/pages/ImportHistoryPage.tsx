import { FileSpreadsheet, History } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportJobDto } from '@/api/dto/studentImport';
import { useGetImportHistoryQuery, useRollBackImportMutation } from '@/api/endpoints/studentImport';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, Modal, PageHeader, useToast, type BadgeTone, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { IMPORT_STATUS_LABELS, type ImportStatus } from '@/domain/students';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DiscardModal } from '../parts/DiscardModal';
import styles from '../studentImport.module.css';

const TONE: Record<ImportStatus, BadgeTone> = { draft: 'info', imported: 'success', failed: 'danger', rolled_back: 'neutral' };
const TYPE_LABEL: Record<ImportJobDto['type'], string> = { students: 'Students', photos: 'Photos' };

type Dialog = { kind: 'rollback'; job: ImportJobDto } | { kind: 'discard'; job: ImportJobDto } | null;

/** Flow 9, screen 15: What was imported, continue a draft, or roll back a wrong file within 24 hours. */
export function ImportHistoryPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const query = useGetImportHistoryQuery({ schoolId });
  const [dialog, setDialog] = useState<Dialog>(null);
  useDocumentTitle('Import history');
  const studentsPath = `/schools/${schoolId}/students`;
  const name = query.data?.schoolName ?? '';
  const can = query.data?.can.import ?? false;

  const when = (j: ImportJobDto): string => formatDateTime(j.finishedAt ?? j.startedAt);

  const actions = (j: ImportJobDto) => (
    <span className={styles.rowActions}>
      {j.status === 'draft' && j.canContinue && (
        <>
          <ButtonLink size="sm" to={`${studentsPath}/import?draft=${j.id}`}>
            Continue
          </ButtonLink>
          <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'discard', job: j })}>
            Discard
          </Button>
        </>
      )}
      {j.status === 'imported' && (
        <Button size="sm" variant="secondary" disabled={!can || !j.rollBack.allowed} onClick={() => setDialog({ kind: 'rollback', job: j })}>
          Roll back
        </Button>
      )}
    </span>
  );

  const detail = (j: ImportJobDto): string | null => {
    if (j.status === 'draft') return `Not saved. Expires ${formatDateTime(j.expiresAt ?? j.startedAt)}.`;
    if (j.status === 'failed') return `${j.failReason ?? 'The import failed.'} Nothing was saved.`;
    if (j.status === 'rolled_back') return `Rolled back by ${j.rolledBackBy ?? 'someone'}${j.rolledBackAt ? ` on ${formatDateTime(j.rolledBackAt)}` : ''}.`;
    if (j.status === 'imported' && !j.rollBack.allowed && j.rollBack.reason) return `This import cannot be rolled back because ${j.rollBack.reason}.`;
    if (j.status === 'imported' && j.rollBack.allowed && j.rollBack.until) return `Can be rolled back until ${formatDateTime(j.rollBack.until)}.`;
    return null;
  };

  const columns: Column<ImportJobDto>[] = [
    {
      key: 'file',
      header: 'File',
      cell: (j) => (
        <span className={styles.tight}>
          <span className={styles.fileLine}>{j.fileName}</span>
          {detail(j) && <span className={styles.small}>{detail(j)}</span>}
        </span>
      ),
    },
    { key: 'type', header: 'Type', cell: (j) => TYPE_LABEL[j.type] },
    { key: 'date', header: 'Date', cell: when },
    { key: 'user', header: 'Run by', cell: (j) => j.runBy },
    { key: 'rows', header: 'Rows', cell: (j) => j.rows.toLocaleString('en-IN'), align: 'right' },
    { key: 'status', header: 'Status', cell: (j) => <Badge tone={TONE[j.status]}>{IMPORT_STATUS_LABELS[j.status]}</Badge> },
    { key: 'actions', header: '', align: 'right', cell: actions },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import history"
        subtitle={name}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: name || 'School', to: `/schools/${schoolId}` }, { label: 'Students', to: studentsPath }, { label: 'Import history' }] : [{ label: 'Students', to: studentsPath }, { label: 'Import history' }]}
        actions={
          can && (
            <ButtonLink to={`${studentsPath}/import`} iconLeft={<FileSpreadsheet size={16} aria-hidden="true" />}>
              Import from Excel
            </ButtonLink>
          )
        }
      />
      <QueryState loading={query.isLoading} error={query.error} retry={() => void query.refetch()} lines={6}>
        {query.data && (
          <>
            {query.data.readOnlyReason && <Alert tone="info">{query.data.readOnlyReason}</Alert>}
            {query.data.jobs.length === 0 ? (
              <Card>
                <EmptyState icon={History} title="No imports yet." actions={can ? <ButtonLink to={`${studentsPath}/import`}>Import from Excel</ButtonLink> : undefined}>
                  Files you import, and photo uploads, are listed here with who ran them.
                </EmptyState>
              </Card>
            ) : (
              <>
                <div className={styles.tableOnly}>
                  <DataTable caption="Import history" columns={columns} rows={query.data.jobs} rowKey={(j) => j.id} />
                </div>
                <div className={styles.cardsOnly}>
                  {query.data.jobs.map((j) => (
                    <div key={j.id} className={styles.itemCard}>
                      <div className={styles.itemHead}>
                        <strong className={styles.fileLine}>{j.fileName}</strong>
                        <Badge tone={TONE[j.status]}>{IMPORT_STATUS_LABELS[j.status]}</Badge>
                      </div>
                      <span className={styles.small}>
                        {TYPE_LABEL[j.type]} · {j.rows.toLocaleString('en-IN')} rows · {when(j)} · {j.runBy}
                      </span>
                      {detail(j) && <span className={styles.small}>{detail(j)}</span>}
                      {actions(j)}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </QueryState>
      {dialog?.kind === 'rollback' && <RollBackModal schoolId={schoolId} job={dialog.job} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'discard' && <DiscardModal schoolId={schoolId} jobId={dialog.job.id} fileName={dialog.job.fileName} onClose={() => setDialog(null)} onDone={() => setDialog(null)} />}
    </div>
  );
}

function RollBackModal({ schoolId, job, onClose }: { schoolId: string; job: ImportJobDto; onClose: () => void }) {
  const toast = useToast();
  const [rollBack, { isLoading }] = useRollBackImportMutation();
  const [refused, setRefused] = useState<string | null>(null);
  const count = job.imported ?? job.rows;

  const run = async () => {
    setRefused(null);
    try {
      toast((await rollBack({ schoolId, jobId: job.id }).unwrap()).message);
      onClose();
    } catch (e) {
      setRefused(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Roll back ${job.fileName}?`}
      description={`${count.toLocaleString('en-IN')} ${count === 1 ? 'student' : 'students'} added by this import will be removed, with the families and guardians the import created. Admission numbers they used are not given to anyone else.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {refused ? 'Close' : 'Cancel'}
          </Button>
          {!refused && (
            <Button variant="danger" onClick={() => void run()} loading={isLoading}>
              Roll back
            </Button>
          )}
        </div>
      }
    >
      {refused && <Alert tone="danger">{refused}</Alert>}
    </Modal>
  );
}
