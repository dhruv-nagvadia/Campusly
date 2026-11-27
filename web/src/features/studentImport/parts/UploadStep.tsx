import { Download, Images } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportStateDto } from '@/api/dto/studentImport';
import { useCreateImportDraftMutation } from '@/api/endpoints/studentImport';
import { Alert, Button, ButtonLink, Card, FileField, Spinner } from '@/components/ui';
import { IMPORT_DRAFT_DAYS, IMPORT_FILE_ACCEPT, IMPORT_MAX_ROWS, IMPORT_TEMPLATE_CSV } from '@/domain/students';
import { formatDate } from '@/lib/format';
import { downloadText } from '../../staff/importFile';
import { ImportFileError, readStudentFile } from '../readTable';
import { DiscardModal } from './DiscardModal';
import styles from '../studentImport.module.css';

interface UploadStepProps {
  schoolId: string;
  state: ImportStateDto;
  onDraft: (jobId: string) => void;
}

/** Step 1 of the import wizard: the template, the file, and the open draft if there is one. */
export function UploadStep({ schoolId, state, onDraft }: UploadStepProps) {
  const [create, { isLoading }] = useCreateImportDraftMutation();
  const [fileError, setFileError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const draft = state.draft;

  const onFile = async (file: File | null) => {
    setFileError(undefined);
    setFormError(null);
    if (!file) return;
    try {
      const body = await readStudentFile(file);
      const created = await create({ schoolId, body }).unwrap();
      onDraft(created.id);
    } catch (e) {
      if (e instanceof ImportFileError) setFileError(e.message);
      else setFormError(errorMessage(e));
    }
  };

  if (state.readOnlyReason) return <Alert tone="info">{state.readOnlyReason}</Alert>;

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}

      {draft && (
        <Card title="You have a draft">
          <div className={styles.stack}>
            <p className={styles.muted}>
              <span className={styles.fileLine}>{draft.fileName}</span>: {draft.rows.toLocaleString('en-IN')} rows, started by {draft.runBy} on {formatDate(draft.startedAt)}. Nothing is saved yet. The draft is kept until {formatDate(draft.expiresAt)} ({IMPORT_DRAFT_DAYS} days). A school can have one draft at a time.
            </p>
            {draft.canContinue ? (
              <div className={styles.pageActions}>
                <Button variant="secondary" onClick={() => setDiscarding(true)}>
                  Discard draft
                </Button>
                <Button onClick={() => onDraft(draft.id)}>Continue draft</Button>
              </div>
            ) : (
              <Alert tone="info">{draft.runBy} started this draft. Only {draft.runBy} or the Principal can continue or discard it.</Alert>
            )}
          </div>
          {discarding && <DiscardModal schoolId={schoolId} jobId={draft.id} fileName={draft.fileName} onClose={() => setDiscarding(false)} onDone={() => setDiscarding(false)} />}
        </Card>
      )}

      <Card title="Upload your file">
        <div className={styles.stack}>
          <p className={styles.muted}>
            Use an Excel (.xlsx) or CSV file with up to {IMPORT_MAX_ROWS.toLocaleString('en-IN')} students{state.yearName ? `. They are added to the academic year ${state.yearName}` : ''}. Only the first sheet is read. The first row has the column headings. You choose which column is which on the next step, and nothing is saved until every row is correct.
          </p>
          <div className={styles.startActions}>
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => downloadText('students-import-template.csv', IMPORT_TEMPLATE_CSV)}>
              Download template
            </Button>
            <ButtonLink variant="secondary" to={`/schools/${schoolId}/students/photos`} iconLeft={<Images size={16} aria-hidden="true" />}>
              Photos zip
            </ButtonLink>
          </div>
          {isLoading ? (
            <div className={styles.inline}>
              <Spinner /> <span className={styles.muted}>Reading the file...</span>
            </div>
          ) : (
            <FileField
              label="Excel or CSV file"
              file={null}
              onFile={(f) => void onFile(f)}
              accept={IMPORT_FILE_ACCEPT}
              disabled={!!draft}
              helper={draft ? 'Finish or discard the open draft first. A school can have one draft at a time.' : 'Dates can be written 14/08/2014 or 2014-08-14.'}
              error={fileError}
            />
          )}
        </div>
      </Card>
    </div>
  );
}
