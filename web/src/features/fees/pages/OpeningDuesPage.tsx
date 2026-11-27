import { History } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OpeningBatchDto, OpeningPreviewDto, OpeningResultDto, OpeningRowDto } from '@/api/dto/fees';
import { useGetOpeningDuesQuery, useImportOpeningDuesMutation, usePreviewOpeningDuesMutation, useReverseOpeningDuesMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Checkbox, DataTable, EmptyState, FileField, Modal, PageHeader, Spinner, Stepper, TextArea, useToast, type Column } from '@/components/ui';
import { OPENING_FILE_MAX_BYTES, REASON_ERROR, REASON_MIN } from '@/domain/fees';
import { downloadText } from '@/features/staff/importFile';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { serverFields } from '../../students/forms';
import { OPENING_TEMPLATE, readOpeningTable, type OpeningTable } from '../openingFile';
import styles from '../fees.module.css';

const STEPS = ['Upload', 'Preview', 'Result'];

/** Flow 11, screen 15: bring the unpaid fees of the old software into the system, so they are collected before current fees. */
export function OpeningDuesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Opening dues');
  const { data, isLoading, error, refetch } = useGetOpeningDuesQuery(schoolId);
  const [step, setStep] = useState(0);
  const [table, setTable] = useState<OpeningTable | null>(null);
  const [preview, setPreview] = useState<OpeningPreviewDto | null>(null);
  const [result, setResult] = useState<OpeningResultDto | null>(null);
  const [replace, setReplace] = useState(false);
  const [fileError, setFileError] = useState<string | undefined>();
  const [reading, setReading] = useState(false);
  const [check, { isLoading: checking }] = usePreviewOpeningDuesMutation();
  const [doImport, { isLoading: importing }] = useImportOpeningDuesMutation();
  const [reversing, setReversing] = useState<OpeningBatchDto | null>(null);

  const reset = () => {
    setStep(0);
    setTable(null);
    setPreview(null);
    setResult(null);
    setReplace(false);
    setFileError(undefined);
  };

  const run = async (t: OpeningTable, withReplace: boolean) => {
    try {
      const p = await check({ schoolId, body: { fileName: t.fileName, headers: t.headers, rows: t.rows, replace: withReplace } }).unwrap();
      setPreview(p);
      setStep(1);
      setFileError(undefined);
    } catch (e) {
      setFileError(serverFields(e)?.fileName ?? errorMessage(e));
    }
  };

  const onFile = async (f: File | null) => {
    if (!f) return reset();
    setFileError(undefined);
    if (f.size > OPENING_FILE_MAX_BYTES) return setFileError('The file is bigger than 5 MB.');
    setReading(true);
    try {
      const t = await readOpeningTable(f);
      setTable(t);
      await run(t, replace);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : errorMessage(e));
    } finally {
      setReading(false);
    }
  };

  const toggleReplace = async (on: boolean) => {
    setReplace(on);
    if (table) await run(table, on);
  };

  const commit = async () => {
    if (!table) return;
    try {
      setResult(await doImport({ schoolId, body: { fileName: table.fileName, headers: table.headers, rows: table.rows, replace } }).unwrap());
      setStep(2);
    } catch (e) {
      setFileError(serverFields(e)?.fileName ?? errorMessage(e));
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader title="Opening dues" subtitle={data ? `Unpaid fees from the old software${data.yearName ? ` · brought into ${data.yearName}` : ''}` : undefined} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.reason && <Alert tone={data.can.import ? 'info' : 'warning'}>{data.reason}</Alert>}
            {data.can.import && (
              <Card title="Import opening dues">
                <div className={styles.stack}>
                  <Stepper steps={STEPS} current={step} />
                  {fileError && <Alert tone="danger">{fileError}</Alert>}
                  {step === 0 && (
                    <div className={styles.fileDrop}>
                      <p className={styles.muted}>One row per student: admission number, amount, the year the dues belong to, remarks. A negative amount is an advance, adjusted against the first dues. Up to 5,000 rows.</p>
                      <div className={styles.inline}>
                        <Button variant="secondary" onClick={() => downloadText('opening-dues-template.csv', `${OPENING_TEMPLATE}\n`)}>
                          Download template
                        </Button>
                      </div>
                      <FileField label="Excel or CSV file" file={table ? { name: table.fileName } : null} onFile={(f) => void onFile(f)} accept=".xlsx,.csv" disabled={reading || checking} helper="The file name, date and your name are kept with the import." />
                      {(reading || checking) && (
                        <span className={styles.inline}>
                          <Spinner size="sm" /> Reading the file...
                        </span>
                      )}
                    </div>
                  )}
                  {step === 1 && preview && <PreviewStep preview={preview} replace={replace} importing={importing} checking={checking} onReplace={(v) => void toggleReplace(v)} onAgain={reset} onContinue={() => void commit()} />}
                  {step === 2 && result && <ResultStep result={result} onAnother={reset} />}
                </div>
              </Card>
            )}
            <Card title="Imports" padded={false}>
              {data.batches.length === 0 ? (
                <EmptyState icon={History} title="No imports yet">
                  Opening dues you import appear here, with the file, date and who imported them.
                </EmptyState>
              ) : (
                <ImportsList batches={data.batches} canRequest={data.can.import} onReverse={setReversing} />
              )}
            </Card>
          </>
        )}
      </QueryState>
      {reversing && <ReversalModal schoolId={schoolId} batch={reversing} onClose={() => setReversing(null)} />}
    </div>
  );
}

/* ---------- preview ---------- */

function PreviewStep({ preview, replace, importing, checking, onReplace, onAgain, onContinue }: { preview: OpeningPreviewDto; replace: boolean; importing: boolean; checking: boolean; onReplace: (v: boolean) => void; onAgain: () => void; onContinue: () => void }) {
  const columns: Column<OpeningRowDto>[] = [
    { key: 'row', header: 'Row', cell: (r) => r.row },
    { key: 'adm', header: 'Admission number', cell: (r) => r.admissionNo },
    { key: 'name', header: 'Student', cell: (r) => r.studentName ?? '-' },
    { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <span className={styles.num}>{r.amount}</span> },
    { key: 'year', header: 'Year', cell: (r) => r.belongsTo },
    {
      key: 'state',
      header: 'Check',
      cell: (r) =>
        r.error ? (
          <Badge tone="danger">{r.error}</Badge>
        ) : r.duplicate ? (
          <Badge tone="warning">{r.canReplace ? (replace ? 'Will replace' : 'Already has opening dues. Skipped.') : 'Already has opening dues, part paid. Skipped.'}</Badge>
        ) : (
          <Badge tone="success">Ready</Badge>
        ),
    },
  ];
  const canReplaceAny = preview.rows.some((r) => r.duplicate && r.canReplace);
  return (
    <div className={styles.stack}>
      <div className={styles.kpis}>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Valid rows</span>
          <span className={styles.kpiValue}>{preview.valid}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Rows with errors</span>
          <span className={styles.kpiValue}>{preview.errors}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Already have dues</span>
          <span className={styles.kpiValue}>{preview.duplicates}</span>
        </div>
        <div className={styles.kpi}>
          <span className={styles.kpiLabel}>Total of valid rows</span>
          <span className={styles.kpiValue}>{formatPaise(preview.total)}</span>
        </div>
      </div>
      {canReplaceAny && <Checkbox label="Replace opening dues of students who already have them" checked={replace} disabled={checking} onChange={(e) => onReplace(e.target.checked)} helper="Only where nothing is paid against the old amount." />}
      {preview.errors > 0 && <Alert tone="warning">Rows with errors are left out. Fix them in the file and upload again, or continue with the valid rows only.</Alert>}
      <div className={styles.tableScroll}>
        <DataTable caption="Preview of the opening dues file" columns={columns} rows={preview.rows} rowKey={(r) => String(r.row)} />
      </div>
      <div className={styles.footerButtons}>
        <Button variant="secondary" onClick={onAgain} disabled={importing}>
          Upload again
        </Button>
        <Button loading={importing} disabled={preview.valid === 0} onClick={onContinue}>
          Continue with valid rows only
        </Button>
      </div>
    </div>
  );
}

function ResultStep({ result, onAnother }: { result: OpeningResultDto; onAnother: () => void }) {
  return (
    <div className={styles.stack}>
      <Alert tone="success" title={`${result.imported} students imported · ${formatPaise(result.total)}`}>
        {`File ${result.fileName} · batch ${result.batchId}. The dues appear in each student's fee plan as "Previous year".`}
        {result.replaced > 0 ? ` ${result.replaced} existing rows were replaced.` : ''}
        {result.skipped > 0 ? ` ${result.skipped} rows were skipped.` : ''}
      </Alert>
      <div>
        <Button variant="secondary" onClick={onAnother}>
          Import another file
        </Button>
      </div>
    </div>
  );
}

/* ---------- imports list and reversal ---------- */

function ImportsList({ batches, canRequest, onReverse }: { batches: OpeningBatchDto[]; canRequest: boolean; onReverse: (b: OpeningBatchDto) => void }) {
  const state = (b: OpeningBatchDto) => (b.status === 'Reversed' ? <Badge tone="neutral">Reversed</Badge> : b.reversalNo ? <Badge tone="warning">{`Reversal waits (${b.reversalNo})`}</Badge> : <Badge tone="success">Imported</Badge>);
  const button = (b: OpeningBatchDto) =>
    b.status === 'Imported' && !b.reversalNo ? (
      <Button size="sm" variant="secondary" disabled={!canRequest} title={canRequest ? undefined : 'Needs fee setup permission.'} onClick={() => onReverse(b)}>
        Request reversal
      </Button>
    ) : null;
  const columns: Column<OpeningBatchDto>[] = [
    { key: 'file', header: 'File', cell: (b) => <strong>{b.fileName}</strong> },
    { key: 'date', header: 'Date', cell: (b) => formatDateTime(b.importedAt) },
    { key: 'by', header: 'Imported by', cell: (b) => b.importedBy },
    { key: 'rows', header: 'Rows', align: 'right', cell: (b) => b.rows },
    { key: 'total', header: 'Total', align: 'right', cell: (b) => <span className={styles.num}>{formatPaise(b.total)}</span> },
    { key: 'status', header: 'Status', cell: state },
    { key: 'act', header: 'Action', align: 'right', cell: button },
  ];
  return (
    <>
      <div className={styles.wideTableOnly}>
        <DataTable caption="Opening dues imports" columns={columns} rows={batches} rowKey={(b) => b.id} />
      </div>
      <div className={styles.wideCardsOnly}>
        {batches.map((b) => (
          <div key={b.id} className={styles.itemCard}>
            <div className={styles.itemHead}>
              <strong>{b.fileName}</strong>
              {state(b)}
            </div>
            <span className={styles.small}>{`${formatDateTime(b.importedAt)} · ${b.importedBy}`}</span>
            <span className={styles.small}>{`${b.rows} rows · ${formatPaise(b.total)}`}</span>
            {button(b) && <div className={styles.cardActions}>{button(b)}</div>}
          </div>
        ))}
      </div>
    </>
  );
}

function ReversalModal({ schoolId, batch, onClose }: { schoolId: string; batch: OpeningBatchDto; onClose: () => void }) {
  const toast = useToast();
  const [reverse, { isLoading }] = useReverseOpeningDuesMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    if (text.length < REASON_MIN) return setError(text ? REASON_ERROR : 'Required');
    setError(undefined);
    try {
      const r = await reverse({ schoolId, batchId: batch.id, reason: text }).unwrap();
      toast(`Sent to the ${r.role === 'principal' ? 'Principal' : 'Trustee'} (${r.requestNo})`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Request reversal"
      description={`${batch.fileName}: ${batch.rows} rows, ${formatPaise(batch.total)}. Only items with nothing paid against them are removed, and only after approval.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Request reversal
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} helper={`At least ${REASON_MIN} characters`} />
      </div>
    </Modal>
  );
}
