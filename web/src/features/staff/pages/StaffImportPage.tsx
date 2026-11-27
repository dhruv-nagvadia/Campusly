import { CheckCircle2, Download } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportCheckDto, ImportCheckRowDto, ImportResultDto } from '@/api/dto/staff';
import { useCheckStaffImportMutation, useGetStaffListQuery, useImportStaffMutation } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, DataTable, FileField, PageHeader, Spinner, Stepper, type Column } from '@/components/ui';
import { IMPORT_COLUMNS, IMPORT_MAX_ROWS, IMPORT_TEMPLATE_CSV, type ImportRowInput } from '@/domain/staff';
import { useDocumentTitle } from '@/lib/hooks';
import { downloadText, errorFileCsv, rowsFromCsv, rowsFromXlsx } from '../importFile';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../staff.module.css';

const STEPS = ['Upload', 'Check', 'Import'];
const SHOWN_PROBLEMS = 100;

/** Flow 5, screen 13: Import staff from a CSV or Excel (.xlsx) file. Upload, check every row, then import the rows that passed. */
export function StaffImportPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Import staff');
  const school = useGetStaffListQuery({ schoolId, pageSize: 1 });
  const [check, checking] = useCheckStaffImportMutation();
  const [run, importing] = useImportStaffMutation();
  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<ImportRowInput[]>([]);
  const [result, setResult] = useState<ImportCheckDto | null>(null);
  const [done, setDone] = useState<ImportResultDto | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const step = done ? 3 : result ? 1 : 0;
  const staffPath = `/schools/${schoolId}/staff`;

  const onFile = async (file: File | null) => {
    setFileError(undefined);
    setFormError(null);
    if (!file) return;
    const isXlsx = /\.xlsx$/i.test(file.name);
    if (!isXlsx && !/\.csv$/i.test(file.name)) {
      setFileError('Upload an Excel file (.xlsx) or a CSV file. Older .xls files: save as .xlsx first (File, Save as).');
      return;
    }
    let parsed;
    try {
      parsed = isXlsx ? await rowsFromXlsx(file) : rowsFromCsv(await file.text());
    } catch {
      setFileError('This file could not be read. Check that it is a real .xlsx or CSV file and is not password protected.');
      return;
    }
    if (parsed.missing.length > 0) {
      setFileError(`The first row must have these columns: ${parsed.missing.join(', ')}.`);
      return;
    }
    if (parsed.rows.length === 0) {
      setFileError('The file has no rows.');
      return;
    }
    if (parsed.rows.length > IMPORT_MAX_ROWS) {
      setFileError(`Use ${IMPORT_MAX_ROWS.toLocaleString('en-IN')} rows or fewer. Split the file and upload it in parts.`);
      return;
    }
    try {
      setFileName(file.name);
      setRows(parsed.rows);
      setResult(await check({ schoolId, body: { fileName: file.name, rows: parsed.rows } }).unwrap());
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const doImport = async () => {
    setFormError(null);
    try {
      setDone(await run({ schoolId, body: { fileName, rows } }).unwrap());
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const again = () => {
    setResult(null);
    setDone(null);
    setRows([]);
    setFileName('');
    setFormError(null);
  };

  const problems = result?.rows.filter((r) => !r.ok) ?? [];
  const columns: Column<ImportCheckRowDto>[] = [
    { key: 'row', header: 'Row', cell: (r) => r.row },
    { key: 'name', header: 'Name', cell: (r) => r.name || <span className={styles.muted}>Blank</span> },
    { key: 'mobile', header: 'Mobile', cell: (r) => r.mobile },
    { key: 'designation', header: 'Designation', cell: (r) => r.designation },
    { key: 'message', header: 'Problem', cell: (r) => r.message },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import staff"
        subtitle={school.data?.schoolName}
        breadcrumb={isTrust && school.data ? [{ label: 'Schools', to: '/schools' }, { label: school.data.schoolName, to: `/schools/${schoolId}` }, { label: 'Staff', to: staffPath }, { label: 'Import' }] : [{ label: 'Staff', to: staffPath }, { label: 'Import' }]}
      />
      <QueryState loading={school.isLoading} error={school.error} retry={() => void school.refetch()} lines={4}>
        {school.data && !school.data.can.import ? (
          <Alert tone="info">{school.data.readOnlyReason ?? 'You cannot import staff.'}</Alert>
        ) : (
          <>
            <Stepper steps={STEPS} current={step} />
            {formError && <Alert tone="danger">{formError}</Alert>}

            {step === 0 && (
              <Card title="Upload your file">
                <div className={styles.stack}>
                  <p className={styles.muted}>
                    Use an Excel (.xlsx) or CSV file. Only the first sheet is read. The first row has these columns: {IMPORT_COLUMNS.join(', ')}. Name, Mobile, Designation, Employment type and Joining date are required. Up to {IMPORT_MAX_ROWS.toLocaleString('en-IN')} people at a time.
                  </p>
                  <div>
                    <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => downloadText('staff-import-template.csv', IMPORT_TEMPLATE_CSV)}>
                      Download template
                    </Button>
                  </div>
                  {checking.isLoading ? (
                    <div className={styles.inline}>
                      <Spinner /> <span className={styles.muted}>Checking every row...</span>
                    </div>
                  ) : (
                    <FileField label="Excel or CSV file" file={fileName ? { name: fileName } : null} onFile={(f) => void onFile(f)} accept=".xlsx,.csv" helper="Dates can be written 17/10/2026 or 2026-10-17." error={fileError} />
                  )}
                </div>
              </Card>
            )}

            {step === 1 && result && (
              <>
                <Card title={`Checked ${fileName}`}>
                  <div className={styles.summary}>
                    <Stat label="Rows" value={result.total} />
                    <Stat label="Ready to import" value={result.ok} />
                    <Stat label="Need fixing" value={result.errors} />
                  </div>
                </Card>
                {result.errors > 0 && (
                  <Card title="Rows that need fixing">
                    <div className={styles.stack}>
                      <p className={styles.muted}>These rows are skipped. Fix them in your sheet and upload the file again, or import the ready rows now and add these people later.</p>
                      <div className={styles.tableOnly}>
                        <DataTable caption="Rows that need fixing" columns={columns} rows={problems.slice(0, SHOWN_PROBLEMS)} rowKey={(r) => String(r.row)} />
                      </div>
                      <div className={styles.cardsOnly}>
                        {problems.slice(0, SHOWN_PROBLEMS).map((r) => (
                          <div key={r.row} className={styles.itemCard}>
                            <strong>
                              Row {r.row}: {r.name || 'No name'}
                            </strong>
                            <span className={styles.docMeta}>
                              {r.mobile} · {r.designation}
                            </span>
                            <span>{r.message}</span>
                          </div>
                        ))}
                      </div>
                      {problems.length > SHOWN_PROBLEMS && <p className={styles.small}>Showing the first {SHOWN_PROBLEMS} of {problems.length}. Download the file for the full list.</p>}
                      <div>
                        <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => downloadText('staff-import-problems.csv', errorFileCsv(result))}>
                          Download problem rows
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}
                <div className={styles.pageActions}>
                  <Button variant="secondary" onClick={again} disabled={importing.isLoading}>
                    Choose another file
                  </Button>
                  <Button onClick={() => void doImport()} loading={importing.isLoading} disabled={result.ok === 0}>
                    {result.ok === 0 ? 'Nothing to import' : `Import ${result.ok} ${result.ok === 1 ? 'person' : 'people'}`}
                  </Button>
                </div>
              </>
            )}

            {step === 3 && done && (
              <Card>
                <div className={styles.stack}>
                  <Alert tone="success" title="Import finished">
                    <span className={styles.inline}>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      {done.imported} {done.imported === 1 ? 'person' : 'people'} added, {done.skipped} skipped, {done.invitesSent} {done.invitesSent === 1 ? 'invite' : 'invites'} sent.
                    </span>
                  </Alert>
                  <div className={styles.pageActions}>
                    <Button variant="secondary" onClick={again}>
                      Import another file
                    </Button>
                    <ButtonLink to={staffPath}>Open staff list</ButtonLink>
                  </div>
                </div>
              </Card>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statNumber}>{value.toLocaleString('en-IN')}</span>
      <span className={styles.muted}>{label}</span>
    </div>
  );
}
