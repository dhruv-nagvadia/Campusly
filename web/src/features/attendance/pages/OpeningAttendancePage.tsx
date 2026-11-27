import { History } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OpeningAttendanceDto, OpeningBatchDto, OpeningPreviewDto, OpeningResultDto, OpeningRowDto } from '@/api/dto/attendancePeriod';
import { useGetOpeningAttendanceQuery, useImportOpeningAttendanceMutation, usePreviewOpeningAttendanceMutation } from '@/api/endpoints/attendancePeriod';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, FileField, PageHeader, Spinner, Stepper, type Column } from '@/components/ui';
import { OPENING_COLUMNS } from '@/domain/attendancePeriod';
import { OPENING_FILE_MAX_BYTES } from '@/domain/fees';
import { downloadText, normalizeSheetDate } from '@/features/staff/importFile';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { readOpeningTable, type OpeningTable } from '../../fees/openingFile';
import { serverFields } from '../../students/forms';
import styles from '../opening.module.css';

const STEPS = ['Upload', 'Preview', 'Result'];
const DENIED_TEXT = 'Only the Principal and the Administrative Officer import opening attendance.';
const NO_YEAR_TEXT = 'No academic year is open yet. Create the current academic year first.';
const NOTHING_TEXT = 'Nothing can be imported: no row is ready. Fix the file and choose it again.';
const TEMPLATE = [OPENING_COLUMNS.join(','), 'ADM/2025/0001,2026-08-31,64,3,1,0,2'].join('\n');

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The "As of" column may hold 17/10/2026 as people type it; the server wants 2026-10-17. */
function withIsoDates(t: OpeningTable): OpeningTable {
  const at = t.headers.findIndex((h) => h.trim().toLowerCase() === 'as of');
  if (at < 0) return t;
  return { ...t, rows: t.rows.map((r) => r.map((c, i) => (i === at ? normalizeSheetDate(c) : c))) };
}

/** Flow 13f, screen F5: bring the attendance totals of the days before Campusly into the year percentage. */
export function OpeningAttendancePage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Opening attendance');
  const { data, isLoading, error, refetch } = useGetOpeningAttendanceQuery({ schoolId });
  const [step, setStep] = useState(0);
  const [table, setTable] = useState<OpeningTable | null>(null);
  const [preview, setPreview] = useState<OpeningPreviewDto | null>(null);
  const [result, setResult] = useState<OpeningResultDto | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [importError, setImportError] = useState<string | undefined>();
  const [reading, setReading] = useState(false);
  const [check, { isLoading: checking }] = usePreviewOpeningAttendanceMutation();
  const [doImport, { isLoading: importing }] = useImportOpeningAttendanceMutation();

  const reset = () => {
    setStep(0);
    setTable(null);
    setPreview(null);
    setResult(null);
    setFileError(undefined);
    setImportError(undefined);
  };

  const onFile = async (f: File | null) => {
    if (!f) return reset();
    reset();
    if (f.size > OPENING_FILE_MAX_BYTES) return setFileError('The file is bigger than 5 MB.');
    setReading(true);
    try {
      const t = withIsoDates(await readOpeningTable(f));
      const p = await check({ schoolId, body: { fileName: t.fileName, headers: t.headers, rows: t.rows } }).unwrap();
      setTable(t);
      setPreview(p);
      setStep(1);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : (serverFields(e)?.fileName ?? errorMessage(e)));
    } finally {
      setReading(false);
    }
  };

  const commit = async () => {
    if (!table) return;
    setImportError(undefined);
    try {
      setResult(await doImport({ schoolId, body: { fileName: table.fileName, headers: table.headers, rows: table.rows } }).unwrap());
      setStep(2);
    } catch (e) {
      setImportError(serverFields(e)?.fileName ?? errorMessage(e));
    }
  };

  return (
    <div className={styles.page}>
      <PageHeader title="Opening attendance" subtitle="Attendance totals of the days before Campusly, added to each student's year percentage." />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <StatusTiles data={data} />
            {!data.can.import ? (
              <Alert tone="warning">{data.reason ?? DENIED_TEXT}</Alert>
            ) : !data.yearName ? (
              <Alert tone="info">{data.reason ?? NO_YEAR_TEXT}</Alert>
            ) : (
              <Card title="Import opening attendance">
                <div className={styles.stack}>
                  <Stepper steps={STEPS} current={step} />
                  {data.reason && <Alert tone="info">{data.reason}</Alert>}
                  {fileError && <Alert tone="danger">{fileError}</Alert>}
                  {step === 0 && (
                    <div className={styles.fileDrop}>
                      <p className={styles.muted}>
                        {`One row per student with the totals up to a date: ${OPENING_COLUMNS.join(', ')}. A later file replaces the totals of a student who already has them. Up to 5,000 rows.`}
                      </p>
                      <Button variant="secondary" onClick={() => downloadText('opening-attendance-template.csv', `${TEMPLATE}\n`)}>
                        Download template
                      </Button>
                      <div className={styles.fileBox}>
                        <FileField
                          label="Excel or CSV file"
                          file={table ? { name: table.fileName } : null}
                          onFile={(f) => void onFile(f)}
                          accept=".xlsx,.csv"
                          disabled={reading || checking}
                          helper="Days before the first daily register only. The file name, date and your name are kept with the import."
                        />
                      </div>
                      {(reading || checking) && (
                        <span className={styles.inline}>
                          <Spinner size="sm" /> Reading the file...
                        </span>
                      )}
                    </div>
                  )}
                  {step === 1 && preview && <PreviewStep preview={preview} importing={importing} error={importError} onAgain={reset} onImport={() => void commit()} />}
                  {step === 2 && result && <ResultStep result={result} onAnother={reset} />}
                </div>
              </Card>
            )}
            <Card title="Recent imports" padded={false}>
              {data.batches.length === 0 ? (
                <EmptyState icon={History} title="No file imported yet">
                  Opening attendance you import appears here, with the file, date and who imported it.
                </EmptyState>
              ) : (
                <BatchTable batches={data.batches} />
              )}
            </Card>
          </>
        )}
      </QueryState>
    </div>
  );
}

/* ---------- status ---------- */

function StatusTiles({ data }: { data: OpeningAttendanceDto }) {
  return (
    <div className={styles.tiles}>
      <div className={styles.tile}>
        <span className={styles.tileLabel}>Academic year</span>
        <span className={styles.tileValueText}>{data.yearName ?? 'None open'}</span>
      </div>
      <div className={styles.tile}>
        <span className={styles.tileLabel}>First daily register</span>
        <span className={styles.tileValueText}>{data.firstRegisterText ?? 'Nobody has marked yet'}</span>
      </div>
      <div className={styles.tile}>
        <span className={styles.tileLabel}>Students with opening totals</span>
        <span className={styles.tileValue}>{data.students}</span>
      </div>
      <div className={styles.tile}>
        <span className={styles.tileLabel}>Last &quot;as of&quot; date</span>
        <span className={styles.tileValueText}>{data.lastAsOfText ?? 'None yet'}</span>
      </div>
    </div>
  );
}

/* ---------- preview ---------- */

const PREVIEW_COLUMNS: Column<OpeningRowDto>[] = [
  { key: 'row', header: 'Row', cell: (r) => <span className={styles.num}>{r.row}</span> },
  { key: 'adm', header: 'Admission No', cell: (r) => <span className={styles.wrapText}>{r.admissionNo}</span> },
  { key: 'name', header: 'Student', cell: (r) => r.studentName ?? '-' },
  { key: 'asOf', header: 'As of', cell: (r) => <span className={styles.num}>{r.asOf}</span> },
  { key: 'marked', header: 'Marked', align: 'right', cell: (r) => <span className={styles.num}>{r.marked}</span> },
  { key: 'absent', header: 'Absent', align: 'right', cell: (r) => <span className={styles.num}>{r.absent}</span> },
  { key: 'leave', header: 'Leave', align: 'right', cell: (r) => <span className={styles.num}>{r.leave}</span> },
  { key: 'half', header: 'Half', align: 'right', cell: (r) => <span className={styles.num}>{r.half}</span> },
  { key: 'late', header: 'Late', align: 'right', cell: (r) => <span className={styles.num}>{r.late}</span> },
  {
    key: 'problem',
    header: 'Problem',
    cell: (r) => (r.error ? <span className={styles.problem}>{r.error}</span> : <span className={styles.small}>Ready</span>),
  },
  { key: 'replaces', header: 'Tag', cell: (r) => (r.replaces ? <Badge tone="info">Replaces earlier</Badge> : null) },
];

function PreviewStep({ preview, importing, error, onAgain, onImport }: { preview: OpeningPreviewDto; importing: boolean; error: string | undefined; onAgain: () => void; onImport: () => void }) {
  const none = preview.valid === 0;
  return (
    <div className={styles.stack}>
      <div className={styles.tiles}>
        <div className={styles.tile}>
          <span className={styles.tileLabel}>Ready</span>
          <span className={styles.tileValue}>{preview.valid}</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.tileLabel}>With errors</span>
          <span className={styles.tileValue}>{preview.errors}</span>
        </div>
        <div className={styles.tile}>
          <span className={styles.tileLabel}>Replace earlier totals</span>
          <span className={styles.tileValue}>{preview.replaces}</span>
        </div>
      </div>
      {preview.errors > 0 && <Alert tone="warning">Rows with errors are left out. Fix them in the file and choose it again, or import the ready rows only.</Alert>}
      {preview.rows.length === 0 ? (
        <EmptyState title="The file has no rows to show">Choose another file.</EmptyState>
      ) : (
        <div className={styles.tableScroll}>
          <DataTable caption="Preview of the opening attendance file" columns={PREVIEW_COLUMNS} rows={preview.rows} rowKey={(r) => String(r.row)} />
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <div className={styles.footer}>
        {none && <p className={styles.reason}>{NOTHING_TEXT}</p>}
        <Button variant="secondary" onClick={onAgain} disabled={importing}>
          Choose another file
        </Button>
        <Button loading={importing} disabled={none} onClick={onImport}>
          {`Import ${plural(preview.valid, 'student', 'students')}`}
        </Button>
      </div>
    </div>
  );
}

function ResultStep({ result, onAnother }: { result: OpeningResultDto; onAnother: () => void }) {
  return (
    <div className={styles.stack}>
      <Alert tone="success" title={`${plural(result.imported, 'student', 'students')} imported, ${result.replaced} replaced.`}>
        {`File ${result.fileName} · batch ${result.batchId}. The totals are part of each student's year percentage now.`}
      </Alert>
      <div>
        <Button variant="secondary" onClick={onAnother}>
          Choose another file
        </Button>
      </div>
    </div>
  );
}

/* ---------- recent imports ---------- */

function BatchTable({ batches }: { batches: OpeningBatchDto[] }) {
  const columns: Column<OpeningBatchDto>[] = [
    { key: 'file', header: 'File', cell: (b) => <strong className={styles.wrapText}>{b.fileName}</strong> },
    { key: 'at', header: 'Imported', cell: (b) => b.importedAtText },
    { key: 'by', header: 'Imported by', cell: (b) => b.importedBy },
    { key: 'rows', header: 'Students', align: 'right', cell: (b) => <span className={styles.num}>{b.rows}</span> },
    { key: 'replaced', header: 'Replaced', align: 'right', cell: (b) => <span className={styles.num}>{b.replaced}</span> },
  ];
  return <DataTable caption="Recent opening attendance imports" columns={columns} rows={batches} rowKey={(b) => b.id} />;
}
