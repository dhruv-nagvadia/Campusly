import { Download } from 'lucide-react';
import { useState, type DragEvent } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { MarkImportResultDto } from '@/api/dto/marks';
import { marksApi, useGetMarkSheetQuery, useImportMarkSheetMutation } from '@/api/endpoints/marks';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Badge, Button, FileField, Modal, Spinner } from '@/components/ui';
import { matchImportHeaders, MARKS_TEXTS } from '@/domain/marks';
import { downloadText } from '@/features/staff/importFile';
import { newRequestId } from '../marksGridUi';
import { MARKS_FILE_ACCEPT, MarksFileError, readMarksFile, type MarksSheetFile } from '../readMarksFile';
import { MarksBehalfDialog } from './MarksBehalfDialog';
import page from '../marks.module.css';
import styles from '../marksImport.module.css';

export interface MarksImportDialogProps {
  schoolId: string;
  sheetId: string;
  /** The grid calls this with the answer (the sheet after the import) and closes the dialog. */
  onDone: (result: MarkImportResultDto) => void;
  onClose: () => void;
  /** "7-B Mathematics" for the template button and the behalf dialog. */
  sheetLabel?: string;
  /** The teacher the sheet belongs to (for the behalf dialog). */
  ownerName?: string | null;
  /** The exam cell is importing into a sheet it does not own and no reason is recorded yet: ask for it first (b6). */
  behalfNeeded?: boolean;
}

const BOM = '﻿';
const rowsText = (n: number): string => `${n} ${n === 1 ? 'row' : 'rows'}`;

/** Screen b5: import marks from a .csv or .xlsx the teacher already keeps. Three steps: template, file, import. Nothing is submitted by accident. */
export function MarksImportDialog({ schoolId, sheetId, onDone, onClose, sheetLabel = 'this sheet', ownerName = null, behalfNeeded = false }: MarksImportDialogProps) {
  const dispatch = useAppDispatch();
  const sheet = useGetMarkSheetQuery({ schoolId, sheetId });
  const [loadTemplate, template] = marksApi.useLazyGetMarkImportTemplateQuery();
  const [runImport, { isLoading: importing }] = useImportMarkSheetMutation();
  const [file, setFile] = useState<MarksSheetFile | null>(null);
  const [fileError, setFileError] = useState<string | undefined>();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [result, setResult] = useState<MarkImportResultDto | null>(null);
  const [confirmCount, setConfirmCount] = useState<number | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  if (behalfNeeded && reason === null) {
    return <MarksBehalfDialog sheetLabel={sheetLabel} ownerName={ownerName} onConfirm={setReason} onClose={onClose} />;
  }

  const components = sheet.data?.components ?? [];
  const pick = async (f: File | null) => {
    setFileError(undefined);
    setError(null);
    setFile(null);
    setConfirmCount(null);
    if (!f) return;
    setReading(true);
    try {
      const read = await readMarksFile(f);
      if (components.length > 0) {
        const match = matchImportHeaders(read.headers, components.map((c) => ({ id: c.id, name: c.name, max: c.max })));
        if (!match.ok) throw new MarksFileError(MARKS_TEXTS.importFileUnreadable);
      }
      setFile(read);
    } catch (e) {
      setFileError(e instanceof MarksFileError ? e.message : MARKS_TEXTS.importFileUnreadable);
    } finally {
      setReading(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void pick(e.dataTransfer.files[0] ?? null);
  };

  const download = async () => {
    setTemplateError(null);
    try {
      const t = await loadTemplate({ schoolId, sheetId }).unwrap();
      downloadText(t.fileName, BOM + t.csv);
    } catch (e) {
      setTemplateError(errorMessage(e));
    }
  };

  const send = async (confirm: boolean) => {
    if (!file) return;
    setError(null);
    try {
      const res = await runImport({
        schoolId,
        sheetId,
        body: { fileName: file.fileName, headers: file.headers, rows: file.rows, confirm: confirm || undefined, onBehalfReason: reason ?? undefined, clientRequestId: newRequestId() },
      }).unwrap();
      setConfirmCount(null);
      setResult(res);
    } catch (e) {
      if (isApiError(e) && e.data.code === 'CONFIRM_REQUIRED') {
        const n = e.data.details?.changes;
        setConfirmCount(typeof n === 'number' ? n : 0);
        return;
      }
      setError(errorMessage(e));
      if (isApiError(e) && ['NOT_OPEN', 'EXAM_LOCKED', 'YEAR_CLOSED', 'NOT_ALLOTTED'].includes(e.data.code)) dispatch(marksApi.util.invalidateTags(['MarksSheets', 'MarksProgress']));
    }
  };

  const downloadErrors = () => {
    if (result?.errorCsv) downloadText(result.errorFileName ?? 'rejected-rows.csv', BOM + result.errorCsv);
  };

  const nothingRead = result !== null && result.marksImported === 0 && result.rejectedCount === 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={`Import marks for ${sheetLabel}`}
      description="Fill the sheet from a spreadsheet. The marks come in as a draft; nothing is submitted."
      size="md"
      locked={importing}
      footer={
        <div className={page.footerButtons}>
          {result ? (
            <Button onClick={() => onDone(result)}>Done</Button>
          ) : confirmCount !== null ? (
            <>
              <Button variant="secondary" onClick={() => setConfirmCount(null)} disabled={importing}>
                Cancel
              </Button>
              <Button loading={importing} onClick={() => void send(true)}>
                Change marks
              </Button>
            </>
          ) : (
            <>
              <Button variant="secondary" onClick={onClose} disabled={importing}>
                Cancel
              </Button>
              <Button loading={importing} disabled={!file || reading} onClick={() => void send(false)}>
                {file ? `Import ${rowsText(file.rows.length)}` : 'Import'}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}

        {result ? (
          <div className={page.stack} role="status">
            <Alert tone={result.rejectedCount > 0 || nothingRead ? 'warning' : 'success'}>
              {nothingRead ? MARKS_TEXTS.importNothing : MARKS_TEXTS.importRead(result.marksImported, result.fileName)}
              {result.rejectedCount > 0 && ` ${MARKS_TEXTS.importRejected(result.rejectedCount)}`}
            </Alert>
            {result.note && <Alert tone="info">{result.note}</Alert>}
            {result.rejectedCount > 0 && (
              <>
                <div className={styles.rejHead}>
                  <p className={page.small}>{`The first ${result.rejected.length} ${result.rejected.length === 1 ? 'row' : 'rows'} are listed here.`}</p>
                  {result.errorCsv && (
                    <Button variant="secondary" size="sm" iconLeft={<Download size={16} aria-hidden="true" />} onClick={downloadErrors}>
                      Download error file
                    </Button>
                  )}
                </div>
                <div className={styles.table}>
                  <table className={styles.tbl}>
                    <caption className="sr-only">Rows that were not imported</caption>
                    <thead>
                      <tr>
                        <th scope="col">Row</th>
                        <th scope="col">Admission number</th>
                        <th scope="col">Student</th>
                        <th scope="col">Problem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.rejected.map((r) => (
                        <tr key={r.rowNumber}>
                          <td>{r.rowNumber}</td>
                          <td>{r.admissionNo || '–'}</td>
                          <td>{r.name || '–'}</td>
                          <td>{r.problem}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className={styles.cards} aria-label="Rows that were not imported">
                  {result.rejected.map((r) => (
                    <li key={r.rowNumber} className={styles.card}>
                      <p className={styles.cardTop}>
                        <Badge tone="neutral">{`Row ${r.rowNumber}`}</Badge>
                        <strong>{r.name || r.admissionNo || '–'}</strong>
                      </p>
                      <p className={page.danger}>{r.problem}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ) : confirmCount !== null ? (
          <Alert tone="warning" title={MARKS_TEXTS.importConfirm(confirmCount)}>
            The sheet is submitted, so this is a correction and makes a new version. The exam cell sees the new marks at once.
          </Alert>
        ) : (
          <>
            <section className={page.stack} aria-labelledby="imp-1">
              <h3 id="imp-1" className={styles.step}>
                1. Template
              </h3>
              <p className={page.muted}>Students are matched by admission number. Use AB, ML or EX for codes.</p>
              <div>
                <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={template.isFetching} onClick={() => void download()}>
                  {`Download the template for ${sheetLabel}`}
                </Button>
              </div>
              {templateError && <Alert tone="danger">{templateError}</Alert>}
            </section>
            <section className={page.stack} aria-labelledby="imp-2">
              <h3 id="imp-2" className={styles.step}>
                2. File
              </h3>
              {reading ? (
                <div className={page.row} role="status">
                  <Spinner /> <span className={page.muted}>Reading the file</span>
                </div>
              ) : (
                // A drop area from 1024 up; the chooser button below works at every width.
                <div className={dragging ? styles.dropOn : styles.drop} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
                  <FileField
                    label="Choose a file"
                    file={file ? { name: file.fileName, size: file.size } : null}
                    onFile={(f) => void pick(f)}
                    accept={MARKS_FILE_ACCEPT}
                    error={fileError}
                    helper="A .csv or .xlsx file with up to 2,000 rows and 2 MB."
                  />
                </div>
              )}
              {file && !fileError && (
                <p className={page.ok} role="status">
                  {`${file.fileName}, ${rowsText(file.rows.length)} read`}
                </p>
              )}
            </section>
            <section className={page.stack} aria-labelledby="imp-3">
              <h3 id="imp-3" className={styles.step}>
                3. Import
              </h3>
              <p className={page.muted}>{file ? 'Press Import to put the marks in the grid as a draft. Rows with a problem are listed and skipped.' : 'Choose a file to continue.'}</p>
              {importing && (
                <div className={page.row} role="status">
                  <Spinner /> <span className={page.muted}>Importing</span>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}
