import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportResultDto, ImportRowDto, ImportRowFilter } from '@/api/dto/studentImport';
import {
  useCommitImportMutation,
  useConfirmImportConsentMutation,
  useFixImportCellMutation,
  useGetImportCheckQuery,
  useGetImportDraftQuery,
  useLazyGetImportErrorFileQuery,
  useLeaveOutImportRowMutation,
} from '@/api/endpoints/studentImport';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Checkbox, Spinner, Tabs, TextField } from '@/components/ui';
import { IMPORT_FIELDS, IMPORT_INLINE_FIX_MAX } from '@/domain/students';
import { downloadText } from '../../staff/importFile';
import { DiscardModal } from './DiscardModal';
import styles from '../studentImport.module.css';

const PAGE_SIZE = 25;
const label = (key: string): string => IMPORT_FIELDS.find((f) => f.key === key)?.label ?? key;
/** The cells worth showing on a row card, in this order, when the file has them. */
const SUMMARY_FIELDS = ['firstName', 'lastName', 'dob', 'gender', 'class', 'division', 'guardianName', 'guardianMobile'] as const;

interface CheckStepProps {
  schoolId: string;
  jobId: string;
  onBack: () => void;
  onDone: (result: ImportResultDto) => void;
  onGone: () => void;
}

/** Step 3: every row is checked on the server. Fix the errors here, confirm consent for sensitive columns, then import. Nothing is saved yet. */
export function CheckStep({ schoolId, jobId, onBack, onDone, onGone }: CheckStepProps) {
  const [filter, setFilter] = useState<ImportRowFilter>('errors');
  const [page, setPage] = useState(1);
  const [discarding, setDiscarding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const check = useGetImportCheckQuery({ schoolId, jobId, query: { filter, page, pageSize: PAGE_SIZE } });
  const draft = useGetImportDraftQuery({ schoolId, jobId });
  const [commit, committing] = useCommitImportMutation();
  const [consent, consenting] = useConfirmImportConsentMutation();
  const [loadFile, loadingFile] = useLazyGetImportErrorFileQuery();

  const data = check.data;
  const summary = data?.summary;

  const runImport = async () => {
    setFormError(null);
    try {
      onDone(await commit({ schoolId, jobId }).unwrap());
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const downloadErrors = async () => {
    setFormError(null);
    try {
      const file = await loadFile({ schoolId, jobId }, false).unwrap();
      downloadText(file.fileName, file.csv);
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  const setConsent = async (confirmed: boolean) => {
    setFormError(null);
    try {
      await consent({ schoolId, jobId, body: { confirmed } }).unwrap();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  if (committing.isLoading) {
    return (
      <Card>
        <div className={styles.inline}>
          <Spinner /> <span className={styles.muted}>Importing {summary?.total.toLocaleString('en-IN') ?? ''} students. Nothing is saved unless every student is added.</span>
        </div>
      </Card>
    );
  }

  const tabs: { id: ImportRowFilter; label: string; count?: number }[] = [
    { id: 'errors', label: 'Errors', count: summary?.errors },
    { id: 'notices', label: 'Sibling links', count: summary?.notices },
    { id: 'all', label: 'All rows', count: summary?.total },
  ];

  return (
    <QueryState loading={check.isLoading} error={check.error} retry={() => void check.refetch()} lines={8}>
      {data && summary && (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Alert tone="info">Nothing is saved yet. Students are added only when you choose Import and every row is correct.</Alert>

          <Card title={`Checked ${data.fileName}`}>
            <div className={styles.summary}>
              <Stat label="Rows" value={summary.total} />
              <Stat label="Valid" value={summary.valid} />
              <Stat label="Errors" value={summary.errors} />
              <Stat label="Sibling links" value={summary.notices} />
            </div>
          </Card>

          {summary.errors > IMPORT_INLINE_FIX_MAX && (
            <Alert
              tone="warning"
              action={
                <Button variant="secondary" size="sm" iconLeft={<Download size={14} aria-hidden="true" />} loading={loadingFile.isFetching} onClick={() => void downloadErrors()}>
                  Download error file
                </Button>
              }
            >
              More than {IMPORT_INLINE_FIX_MAX} rows have errors. Download the error file, fix it and upload again.
            </Alert>
          )}

          {summary.needsConsent && (
            <Card title="Sensitive columns">
              <div className={styles.stack}>
                <p className={styles.muted}>This file has Aadhaar, category, religion or APAAR ID values. Only the last 4 digits of an Aadhaar number are kept. A consent record is made for each purpose.</p>
                <Checkbox label="Signed consent forms are held for every row" checked={summary.consentConfirmed} disabled={consenting.isLoading} onChange={(e) => void setConsent(e.target.checked)} />
                {draft.data?.consentConfirmedBy && summary.consentConfirmed && <p className={styles.small}>Confirmed by {draft.data.consentConfirmedBy}.</p>}
              </div>
            </Card>
          )}

          <Tabs label="Rows to show" value={filter} onChange={(id) => (setFilter(id as ImportRowFilter), setPage(1))} items={tabs.map((t) => ({ id: t.id, label: t.label, count: t.count }))} />
          <div role="tabpanel" className={styles.stack}>
            {data.rows.length === 0 ? (
              <p className={styles.muted}>{filter === 'errors' ? 'No rows have errors.' : filter === 'notices' ? 'No student joins an existing family.' : 'No rows.'}</p>
            ) : (
              data.rows.map((r) => <RowCard key={`${r.row}-${r.status}`} row={r} fields={data.fields} schoolId={schoolId} jobId={jobId} canFix={summary.inlineFix} />)
            )}
            {data.matching > PAGE_SIZE && (
              <div className={styles.pager}>
                <Button variant="secondary" size="sm" disabled={page <= 1 || check.isFetching} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <span className={styles.small}>
                  Page {data.page} of {Math.ceil(data.matching / data.pageSize)}
                </span>
                <Button variant="secondary" size="sm" disabled={page * PAGE_SIZE >= data.matching || check.isFetching} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            )}
          </div>

          <div className={styles.pageActions}>
            <Button variant="secondary" onClick={() => setDiscarding(true)}>
              Discard draft
            </Button>
            <Button variant="secondary" onClick={onBack}>
              Back to columns
            </Button>
            <Button onClick={() => void runImport()} disabled={!summary.canImport}>
              {summary.total === 1 ? 'Import 1 student' : `Import ${summary.total.toLocaleString('en-IN')} students`}
            </Button>
          </div>
          {!summary.canImport && summary.importReason && <p className={styles.small}>{summary.importReason}</p>}
          {discarding && <DiscardModal schoolId={schoolId} jobId={jobId} fileName={data.fileName} onClose={() => setDiscarding(false)} onDone={onGone} />}
        </div>
      )}
    </QueryState>
  );
}

function Stat({ label: text, value }: { label: string; value: number }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statNumber}>{value.toLocaleString('en-IN')}</span>
      <span className={styles.muted}>{text}</span>
    </div>
  );
}

/** One row of the file: its values, what is wrong, and (up to 50 error rows) a box to fix each wrong value. */
function RowCard({ row, fields, schoolId, jobId, canFix }: { row: ImportRowDto; fields: string[]; schoolId: string; jobId: string; canFix: boolean }) {
  const [fix, fixing] = useFixImportCellMutation();
  const [leaveOut, leaving] = useLeaveOutImportRowMutation();
  const [values, setValues] = useState<Record<string, string>>(row.cells);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const shown = SUMMARY_FIELDS.filter((f) => fields.includes(f));
  const isError = row.status === 'error';

  const save = async (field: string) => {
    setFormError(null);
    setErrors((e) => ({ ...e, [field]: '' }));
    try {
      await fix({ schoolId, jobId, row: row.row, body: { field, value: values[field] ?? '' } }).unwrap();
    } catch (e) {
      setErrors((x) => ({ ...x, [field]: errorMessage(e) }));
    }
  };

  const remove = async () => {
    setFormError(null);
    try {
      await leaveOut({ schoolId, jobId, row: row.row }).unwrap();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <div className={`${styles.itemCard} ${isError ? styles.itemError : ''}`}>
      <div className={styles.itemHead}>
        <strong>Row {row.row}</strong>
        {row.status === 'ok' && <Badge tone="success">Valid</Badge>}
        {row.status === 'notice' && <Badge tone="info">Sibling link</Badge>}
        {isError && <Badge tone="danger">{row.problems.length === 1 ? '1 error' : `${row.problems.length} errors`}</Badge>}
      </div>
      <dl className={styles.cellList}>
        {shown.map((f) => (
          <div key={f} className={styles.cell}>
            <dt className={styles.cellLabel}>{label(f)}</dt>
            <dd className={styles.cellValue}>{row.cells[f] || '-'}</dd>
          </div>
        ))}
      </dl>
      {row.notice && <span className={styles.notice}>{row.notice}</span>}
      {formError && <Alert tone="danger">{formError}</Alert>}
      {isError && (
        <ul className={styles.problems}>
          {row.problems.map((p, i) => (
            <li key={`${p.field}-${i}`} className={styles.problem}>
              {canFix && p.field ? (
                <div className={styles.problemEdit}>
                  <TextField label={label(p.field)} value={values[p.field] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [p.field as string]: e.target.value }))} error={errors[p.field] || p.message} />
                  <Button variant="secondary" size="sm" loading={fixing.isLoading} onClick={() => void save(p.field as string)}>
                    Save
                  </Button>
                </div>
              ) : (
                <span>{p.field ? `${label(p.field)}: ` : ''}{p.message}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      {isError && canFix && (
        <div>
          <Button variant="ghost" size="sm" iconLeft={<Trash2 size={14} aria-hidden="true" />} loading={leaving.isLoading} onClick={() => void remove()}>
            Leave out this row
          </Button>
        </div>
      )}
    </div>
  );
}
