import { CheckCircle2, Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { RteCheckDto, RteImportResultDto, RteImportRowDto } from '@/api/dto/enquiries';
import { useCheckRteImportMutation, useGetRteImportStateQuery, useImportRteListMutation } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, FileField, PageHeader, ProgressBar, Select, Spinner, Stepper, TextField, type Column } from '@/components/ui';
import { RTE_IMPORT_FIELDS, type RteImportKey } from '@/domain/admissions';
import { guessRteMapping, RTE_IMPORT_MAX_ROWS, RTE_TEMPLATE_CSV } from '@/domain/enquiries';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { readRteTable, type RteTable } from '../parts/rteFile';
import styles from '../enquiries.module.css';

const STEPS = ['Upload', 'Map columns', 'Preview', 'Result'];
const SHOWN_ROWS = 100;
const NOT_IN_FILE = '';
const labelOf = (key: string) => RTE_IMPORT_FIELDS.find((f) => f.key === key)?.label ?? key;

const STATUS_LABELS: Record<RteImportRowDto['status'], string> = { ok: 'Will be added', duplicate: 'Skipped, duplicate', error: 'Error' };

/** Flow 10, screen 15: bring the state RTE allotment list in as applications with the fee waived. Nothing is saved until every row is clean. */
export function RteImportPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Import RTE list');
  const state = useGetRteImportStateQuery(schoolId);
  const [check, checking] = useCheckRteImportMutation();
  const [run, importing] = useImportRteListMutation();
  const [step, setStep] = useState(0);
  const [round, setRound] = useState('');
  const [roundError, setRoundError] = useState<string | undefined>();
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState<string | undefined>();
  const [table, setTable] = useState<RteTable | null>(null);
  const [mapping, setMapping] = useState<Record<RteImportKey, number | null> | null>(null);
  const [result, setResult] = useState<RteCheckDto | null>(null);
  const [done, setDone] = useState<RteImportResultDto | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const s = state.data;
  const base = `/schools/${schoolId}/admissions`;
  const roundValue = round === '' ? (s?.nextRound ?? 1) : Number(round);

  const again = () => {
    setStep(0);
    setTable(null);
    setMapping(null);
    setResult(null);
    setDone(null);
    setFileName('');
    setFileError(undefined);
    setFailed(null);
    setFormError(null);
  };

  const onFile = async (file: File | null) => {
    setFileError(undefined);
    setFormError(null);
    if (!file) return;
    try {
      const t = await readRteTable(file);
      setFileName(file.name);
      setTable(t);
      setMapping(guessRteMapping(t.headers));
      setStep(1);
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'This file could not be read.');
    }
  };

  const request = () => {
    if (!table || !mapping) return null;
    return { fileName, round: roundValue, headers: table.headers, rows: table.rows, mapping };
  };

  const toPreview = async () => {
    const body = request();
    setFormError(null);
    if (!body || !mapping) return;
    const missing = RTE_IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === null).map((f) => f.label);
    if (missing.length > 0) {
      setFormError(`Choose a column for: ${missing.join(', ')}.`);
      return;
    }
    if (!Number.isInteger(roundValue) || roundValue < 1 || roundValue > 9) {
      setRoundError('Round is a number from 1 to 9');
      setStep(0);
      return;
    }
    try {
      setResult(await check({ schoolId, body }).unwrap());
      setStep(2);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const doImport = async () => {
    const body = request();
    setFormError(null);
    setFailed(null);
    if (!body) return;
    try {
      setDone(await run({ schoolId, body }).unwrap());
      setStep(3);
    } catch (e) {
      setFailed(errorMessage(e));
    }
  };

  const hasErrors = (result?.summary.errors ?? 0) > 0;
  const nothingToAdd = (result?.summary.toAdd ?? 0) === 0;
  const importBlock = hasErrors ? 'Fix the rows with errors in your file and upload it again. Nothing is saved while errors exist.' : nothingToAdd ? 'Every row is a duplicate, so there is nothing to add.' : undefined;

  const previewColumns: Column<RteImportRowDto>[] = [
    { key: 'row', header: 'Row', cell: (r) => r.row },
    ...(result?.fields ?? []).map((f) => ({
      key: f,
      header: labelOf(f),
      cell: (r: RteImportRowDto) => r.cells[f] || '-',
    })),
    {
      key: 'status',
      header: 'Result',
      cell: (r) => (
        <span className={r.status === 'ok' ? styles.rowOk : r.status === 'error' ? styles.rowBad : styles.rowDup}>
          {STATUS_LABELS[r.status]}
          {r.message ? `: ${r.message}` : ''}
        </span>
      ),
    },
  ];
  // Errors first, so the person sees what to fix; clean rows after
  const shownRows = [...(result?.rows ?? [])].sort((a, b) => Number(b.status === 'error') - Number(a.status === 'error') || a.row - b.row).slice(0, SHOWN_ROWS);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Import RTE list"
        subtitle={s ? `${s.schoolName}${s.year ? ` · ${s.year.name}` : ''}` : undefined}
        breadcrumb={[
          ...(isTrust && s ? [{ label: 'Schools', to: '/schools' }, { label: s.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Applications', to: `${base}/applications` },
          { label: 'Import RTE list' },
        ]}
      />
      <QueryState loading={state.isLoading} error={state.error} retry={() => void state.refetch()} lines={6}>
        {s && (
          <>
            {s.readOnlyReason && <Alert tone="info">{s.readOnlyReason}</Alert>}
            {s.rteClass && (
              <Card title={`RTE seats in ${s.rteClass.label}`}>
                <div className={styles.stack}>
                  <ProgressBar value={s.seats.taken} max={Math.max(1, s.seats.reserved)} label={`${s.seats.taken} of ${s.seats.reserved} RTE seats taken`} />
                  <p className={styles.muted}>
                    {s.seats.reserved} reserved, {s.seats.taken} taken, {s.seats.left} left. Rows beyond the seats left are marked "No RTE seat left".
                  </p>
                </div>
              </Card>
            )}
            {!s.can.import ? (
              <Alert tone="warning" action={<Link to={`${base}/settings`}>Open admission settings</Link>}>
                {s.reason ?? s.readOnlyReason ?? 'You cannot import an RTE list.'}
              </Alert>
            ) : (
              <>
                <Stepper steps={STEPS} current={step} />
                {formError && <Alert tone="danger">{formError}</Alert>}

                {step === 0 && (
                  <Card title="Upload the allotment list">
                    <div className={styles.stack}>
                      <p className={styles.muted}>
                        Use an Excel (.xlsx) or CSV file, up to {RTE_IMPORT_MAX_ROWS} rows. Only the first sheet is read. The first row has the column headings. Each row needs the child's first name and date of birth. RTE children pay no fee and take no test.
                      </p>
                      <div>
                        <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => downloadText('rte-import-template.csv', RTE_TEMPLATE_CSV)}>
                          Download template
                        </Button>
                      </div>
                      <TextField
                        label="Round"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={9}
                        value={round === '' ? String(s.nextRound) : round}
                        onChange={(e) => {
                          setRound(e.target.value);
                          setRoundError(undefined);
                        }}
                        helper="The allotment round this list belongs to."
                        error={roundError}
                      />
                      <FileField label="Excel or CSV file" required file={fileName ? { name: fileName } : null} onFile={(f) => void onFile(f)} accept=".xlsx,.csv" error={fileError} helper="The file is kept for audit with the import." />
                    </div>
                  </Card>
                )}

                {step === 1 && table && mapping && (
                  <Card title={`Match the columns of ${fileName}`}>
                    <div className={styles.stack}>
                      <p className={styles.muted}>
                        {table.rows.length} {table.rows.length === 1 ? 'row' : 'rows'} found. Check which column holds each detail. We guessed from the headings.
                      </p>
                      {RTE_IMPORT_FIELDS.map((f) => {
                        const col = mapping[f.key];
                        const used = new Set(Object.entries(mapping).filter(([k, v]) => k !== f.key && v !== null).map(([, v]) => v));
                        return (
                          <div key={f.key} className={styles.mapRow}>
                            <Select
                              label={f.label}
                              required={f.required}
                              value={col === null ? NOT_IN_FILE : String(col)}
                              onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === NOT_IN_FILE ? null : Number(e.target.value) })}
                              options={[
                                { value: NOT_IN_FILE, label: f.required ? 'Choose a column' : 'Not in my file' },
                                ...table.headers.map((h, i) => ({ value: String(i), label: h || `Column ${i + 1}`, disabled: used.has(i) })),
                              ]}
                            />
                            <span className={styles.sample}>{col !== null ? `Example: ${table.rows[0]?.[col] || 'empty'}` : ''}</span>
                          </div>
                        );
                      })}
                      {checking.isLoading && (
                        <div className={styles.inline}>
                          <Spinner /> <span className={styles.muted}>Checking every row...</span>
                        </div>
                      )}
                      <div className={styles.pageActions}>
                        <Button variant="secondary" onClick={again} disabled={checking.isLoading}>
                          Choose another file
                        </Button>
                        <Button onClick={() => void toPreview()} loading={checking.isLoading}>
                          Check rows
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}

                {step === 2 && result && (
                  <>
                    <Alert tone="info">Nothing is saved yet. Look at the rows below, then choose Import.</Alert>
                    <div className={styles.summary}>
                      <Stat label="Rows in the file" value={result.summary.total} />
                      <Stat label="Will be added" value={result.summary.toAdd} />
                      <Stat label="Skipped, duplicates" value={result.summary.duplicates} />
                      <Stat label="Rows with errors" value={result.summary.errors} />
                    </div>
                    {hasErrors && <Alert tone="danger">{result.summary.errors} {result.summary.errors === 1 ? 'row has an error' : 'rows have errors'}. Fix them in your file and upload it again. Nothing is imported while errors exist.</Alert>}
                    {failed && (
                      <Alert tone="danger" title="The import failed. Nothing was saved.">
                        {failed}
                      </Alert>
                    )}
                    <Card title={`Rows of ${result.fileName}, round ${result.round}`}>
                      <div className={styles.stack}>
                        <div className={styles.wideTableOnly}>
                          <DataTable caption="RTE list preview" columns={previewColumns} rows={shownRows} rowKey={(r) => String(r.row)} />
                        </div>
                        <div className={styles.wideCardsOnly}>
                          {shownRows.map((r) => (
                            <div key={r.row} className={styles.itemCard}>
                              <div className={styles.itemHead}>
                                <strong>
                                  Row {r.row}: {[r.cells.firstName, r.cells.lastName].filter(Boolean).join(' ') || 'No name'}
                                </strong>
                                <Badge tone={r.status === 'ok' ? 'success' : r.status === 'error' ? 'danger' : 'neutral'}>{STATUS_LABELS[r.status]}</Badge>
                              </div>
                              <span className={styles.docMeta}>{r.cells.dob ? `Born ${r.cells.dob}` : 'No date of birth'}</span>
                              {r.message && <span className={r.status === 'error' ? styles.rowBad : styles.rowDup}>{r.message}</span>}
                            </div>
                          ))}
                        </div>
                        {result.rows.length > SHOWN_ROWS && <p className={styles.small}>Showing the first {SHOWN_ROWS} of {result.rows.length} rows, errors first.</p>}
                      </div>
                    </Card>
                    <div className={styles.pageActions}>
                      <Button variant="secondary" onClick={again} disabled={importing.isLoading}>
                        Choose another file
                      </Button>
                      <Button variant="secondary" onClick={() => setStep(1)} disabled={importing.isLoading}>
                        Back to columns
                      </Button>
                      <Button onClick={() => void doImport()} loading={importing.isLoading} disabled={!!importBlock} title={importBlock}>
                        {result.summary.toAdd > 0 ? `Import ${result.summary.toAdd} ${result.summary.toAdd === 1 ? 'child' : 'children'}` : 'Import'}
                      </Button>
                    </div>
                    {importBlock && <p className={styles.small}>{importBlock}</p>}
                  </>
                )}

                {step === 3 && done && (
                  <Card>
                    <div className={styles.stack}>
                      <Alert tone="success" title="Import finished">
                        <span className={styles.inline}>
                          <CheckCircle2 size={16} aria-hidden="true" />
                          {done.added} applications added. {done.skipped} skipped.
                        </span>
                      </Alert>
                      <div className={styles.pageActions}>
                        <Button variant="secondary" onClick={again}>
                          Import another list
                        </Button>
                        <ButtonLink to={`${base}/applications`}>Open applications</ButtonLink>
                      </div>
                    </div>
                  </Card>
                )}

                {step < 3 && s.history.length > 0 && (
                  <Card title="Earlier imports">
                    <ul className={styles.timeline}>
                      {s.history.map((h) => (
                        <li key={h.id} className={styles.timelineItem}>
                          <strong>
                            Round {h.round}: {h.fileName}
                          </strong>
                          <span className={styles.docMeta}>
                            {h.added} added, {h.skipped} skipped, {h.rowCount} rows · {h.importedBy} · {formatDateTime(h.importedAt)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </>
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
      <span className={styles.statLabel}>{label}</span>
    </div>
  );
}
