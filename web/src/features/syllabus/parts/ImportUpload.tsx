import { Download } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ImportPreviewDto } from '@/api/dto/syllabus';
import { useLazyGetImportTemplateQuery, usePreviewSyllabusImportMutation } from '@/api/endpoints/syllabus';
import { Alert, Badge, Button, Card, FileField, Spinner } from '@/components/ui';
import { SYLLABUS_LIMITS } from '@/domain/syllabus';
import { downloadText } from '@/features/staff/importFile';
import { FILE_ACCEPT, readSyllabusFile, SyllabusFileError, type SyllabusSheet } from '../readSyllabusFile';
import type { SyllabusTarget } from '../syllabusUi';
import styles from '../syllabusImport.module.css';

const COLUMNS = ['Unit', 'Chapter', 'Topic', 'Outcome', 'Periods', 'Term (optional)', 'Outcome code (optional)'];

interface Props {
  schoolId: string;
  target: SyllabusTarget;
  onChecked: (sheet: SyllabusSheet, preview: ImportPreviewDto) => void;
}

/** Step 1 of the syllabus import (screen c4): the template, the columns, and the file. The file is read here and checked by the server at once. */
export function ImportUpload({ schoolId, target, onChecked }: Props) {
  const [loadTemplate, template] = useLazyGetImportTemplateQuery();
  const [preview, { isLoading: checking }] = usePreviewSyllabusImportMutation();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);

  const onFile = async (file: File | null) => {
    setFileError(undefined);
    setFormError(null);
    if (!file) return;
    setReading(true);
    try {
      const sheet = await readSyllabusFile(file);
      const result = await preview({ schoolId, body: { classId: target.classId, stream: target.stream, subjectId: target.subjectId, fileName: sheet.fileName, headers: sheet.headers, rows: sheet.rows } }).unwrap();
      onChecked(sheet, result);
    } catch (e) {
      if (e instanceof SyllabusFileError) setFileError(e.message);
      else setFormError(errorMessage(e));
    } finally {
      setReading(false);
    }
  };

  const download = async () => {
    setTemplateError(null);
    try {
      const t = await loadTemplate({ schoolId }).unwrap();
      downloadText(t.fileName, t.csv);
    } catch (e) {
      setTemplateError(errorMessage(e));
    }
  };

  const busy = reading || checking;

  return (
    <div className={styles.stack}>
      {formError && <Alert tone="danger">{formError}</Alert>}
      <Card title="Your file">
        <div className={styles.stack}>
          <p className={styles.muted}>
            {`Use an Excel (.xlsx) or CSV file with up to ${SYLLABUS_LIMITS.importRows.toLocaleString('en-IN')} rows and ${SYLLABUS_LIMITS.importMb} MB. Only the first sheet is read. The first row has the column headings of the template. Nothing is saved until you press Import.`}
          </p>
          <div className={styles.actions}>
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={template.isFetching} onClick={() => void download()}>
              Download template
            </Button>
          </div>
          {templateError && <Alert tone="danger">{templateError}</Alert>}
          {busy ? (
            <div className={styles.inline} role="status">
              <Spinner /> <span className={styles.muted}>{reading && !checking ? 'Reading the file...' : 'Checking the rows...'}</span>
            </div>
          ) : (
            <FileField label="Excel or CSV file" file={null} onFile={(f) => void onFile(f)} accept={FILE_ACCEPT} error={fileError} helper={`For ${target.classLabel} ${target.subjectName}.`} />
          )}
        </div>
      </Card>
      <Card title="Columns">
        <div className={styles.stack}>
          <ul className={styles.columns} aria-label="Template columns">
            {COLUMNS.map((c) => (
              <li key={c}>
                <Badge tone="neutral">{c}</Badge>
              </li>
            ))}
          </ul>
          <ul className={styles.rules}>
            <li>A blank Unit or Chapter cell means the same as the row above.</li>
            <li>Periods belong to the chapter: write them on its first row.</li>
            <li>A row can have a topic, an outcome, or both.</li>
          </ul>
        </div>
      </Card>
    </div>
  );
}
