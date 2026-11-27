import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ImportCommitResultDto, ImportPreviewDto } from '@/api/dto/syllabus';
import { useCommitSyllabusImportMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Card, Radio, RadioGroup } from '@/components/ui';
import { id } from '@/lib/ids';
import type { SyllabusSheet } from '../readSyllabusFile';
import { countsText, editorPath, plural, type SyllabusTarget } from '../syllabusUi';
import { TreePreview } from './TreePreview';
import styles from '../syllabusImport.module.css';

const PAGE = 10;
type Mode = 'replace' | 'add';

interface Props {
  schoolId: string;
  target: SyllabusTarget;
  sheet: SyllabusSheet;
  preview: ImportPreviewDto;
  onBack: () => void;
  onDone: (result: ImportCommitResultDto) => void;
}

/** Step 2 of the syllabus import (screen c4): what the file holds, the problems, replace or add, and Import. */
export function ImportCheck({ schoolId, target, sheet, preview, onBack, onDone }: Props) {
  const [commit, { isLoading }] = useCommitSyllabusImportMutation();
  const [mode, setMode] = useState<Mode | ''>('');
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const requestId = useRef(id('imp'));

  const hasDraft = preview.existingDraftId !== null;
  const blocked = preview.readOnlyReason !== null && !preview.canImport;
  const errors = showAll ? preview.errors : preview.errors.slice(0, PAGE);
  const canRun = preview.canImport && (!hasDraft || mode !== '') && !published;

  const run = async () => {
    setError(null);
    try {
      const result = await commit({
        schoolId,
        body: { classId: target.classId, stream: target.stream, subjectId: target.subjectId, fileName: sheet.fileName, headers: sheet.headers, rows: sheet.rows, mode: mode || 'add', clientRequestId: requestId.current },
      }).unwrap();
      onDone(result);
    } catch (e) {
      requestId.current = id('imp');
      if (errorCode(e) === 'SYLLABUS_PUBLISHED') setPublished(true);
      setError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      {(published || (blocked && preview.readOnlyReason)) && (
        <Alert tone="info" title="This syllabus is Published. A file can only fill a Draft.">
          {published ? 'Use Edit published syllabus to change it. ' : `${preview.readOnlyReason ?? ''} `}
          <Link to={editorPath(schoolId, target.classId, target.subjectId, target.stream)}>Open the syllabus</Link>
        </Alert>
      )}
      {error && !published && <Alert tone="danger">{error}</Alert>}

      <p className="sr-only" role="status">{`${plural(preview.rowsRead, 'row')} read, ${plural(preview.errorRows, 'row')} with problems`}</p>
      <ul className={styles.tiles} aria-label={`Check of ${preview.fileName}`}>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Rows read</span>
          <span className={styles.tileValue}>{preview.rowsRead.toLocaleString('en-IN')}</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Valid rows</span>
          <span className={styles.tileValue}>{preview.validRows.toLocaleString('en-IN')}</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileLabel}>Rows with problems</span>
          <span className={styles.tileValue}>{preview.errorRows.toLocaleString('en-IN')}</span>
        </li>
      </ul>

      <Card title="What the valid rows make">
        <div className={styles.stack}>
          <p className={styles.muted}>{`${countsText(preview.counts)}, ${plural(preview.counts.outcomes, 'outcome')}.`}</p>
          {preview.tree.length > 0 && <TreePreview units={preview.tree} label="Preview of the valid rows" />}
        </div>
      </Card>

      {preview.errors.length > 0 && (
        <Card title="Problems">
          <div className={styles.stack}>
            <p className={styles.muted}>Only the valid rows are imported. The others are left out and can be downloaded.</p>
            <ul className={styles.problems} aria-label="Problems in the file">
              {errors.map((p) => (
                <li key={`${p.row}-${p.field}-${p.message}`} className={styles.problem}>
                  <span className={styles.problemWhere}>{`Row ${p.row}, ${p.field}`}</span>
                  <span>{p.message}</span>
                </li>
              ))}
            </ul>
            {preview.errors.length > PAGE && (
              <div className={styles.actions}>
                <Button variant="secondary" size="sm" onClick={() => setShowAll((v) => !v)}>
                  {showAll ? 'Show fewer' : `Show all ${preview.errors.length.toLocaleString('en-IN')}`}
                </Button>
              </div>
            )}
          </div>
        </Card>
      )}

      {hasDraft && preview.canImport && (
        <Card title="This class already has a Draft">
          <div className={styles.mode}>
            <p className={styles.muted}>{preview.existingDraftCounts ? `The Draft holds ${countsText(preview.existingDraftCounts)}.` : 'The Draft already has content.'}</p>
            <RadioGroup legend="What should the import do?">
              <Radio
                name="mode"
                label="Replace the Draft"
                helper={`${preview.existingDraftCounts ? plural(preview.existingDraftCounts.chapters, 'chapter') : 'The chapters'} in the Draft are removed.`}
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              <Radio name="mode" label="Add to the Draft" helper="The imported units are added after the existing ones." checked={mode === 'add'} onChange={() => setMode('add')} />
            </RadioGroup>
          </div>
        </Card>
      )}

      {!preview.canImport && !blocked && !published && <Alert tone="warning">No row is valid. Fix the file and choose it again.</Alert>}

      <div className={styles.actions}>
        <Button variant="secondary" onClick={onBack} disabled={isLoading}>
          Choose another file
        </Button>
        <Button loading={isLoading} disabled={!canRun} onClick={() => void run()}>
          {`Import ${plural(preview.validRows, 'valid row')}`}
        </Button>
      </div>
      {hasDraft && preview.canImport && mode === '' && <p className={styles.small}>Choose Replace or Add to continue.</p>}
    </div>
  );
}
