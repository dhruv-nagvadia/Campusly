import { CheckCircle2, Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ImportCommitResultDto, ImportPreviewDto } from '@/api/dto/syllabus';
import { useGetSyllabusSlotQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, PageHeader, Stepper } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { ImportCheck } from '../parts/ImportCheck';
import { ImportUpload } from '../parts/ImportUpload';
import type { SyllabusSheet } from '../readSyllabusFile';
import { countsText, editorPath, plannerPath, subjectTitle, type SyllabusTarget } from '../syllabusUi';
import styles from '../syllabusImport.module.css';

const STEPS = ['Upload', 'Check', 'Import'];
type Step = 'upload' | 'check' | 'done';
const INDEX: Record<Step, number> = { upload: 0, check: 1, done: 3 };

/** Flow 14c-1, screen c4: import a syllabus from an Excel or CSV file into a Draft. The valid rows are imported; the others can be downloaded. */
export function SyllabusImportPage() {
  const { schoolId } = useSchoolArea();
  const [params] = useSearchParams();
  const classId = params.get('classId') ?? '';
  const subjectId = params.get('subjectId') ?? '';
  const stream = params.get('stream') ?? '';
  useDocumentTitle('Import a syllabus');

  const slot = useGetSyllabusSlotQuery({ schoolId, classId, subjectId, stream }, { skip: classId === '' || subjectId === '' });
  const [step, setStep] = useState<Step>('upload');
  const [sheet, setSheet] = useState<SyllabusSheet | null>(null);
  const [preview, setPreview] = useState<ImportPreviewDto | null>(null);
  const [result, setResult] = useState<ImportCommitResultDto | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step === 'done') heading.current?.focus();
  }, [step]);

  const planner = plannerPath(schoolId);
  const restart = () => {
    setSheet(null);
    setPreview(null);
    setResult(null);
    setStep('upload');
  };

  if (classId === '' || subjectId === '') {
    return (
      <div className={styles.page}>
        <PageHeader title="Import a syllabus" breadcrumb={[{ label: 'Syllabus planner', to: planner }, { label: 'Import' }]} />
        <Alert tone="info">
          Choose a class and subject from the planner. <Link to={planner}>Syllabus planner</Link>
        </Alert>
      </div>
    );
  }

  const s = slot.data;
  const target: SyllabusTarget | null = s ? { classId: s.classId, classLabel: s.classLabel, board: s.board, stream: s.stream, streamLabel: s.streamLabel, subjectId: s.subjectId, subjectName: s.subjectName } : null;
  const title = s ? `${s.classLabel} ${subjectTitle(s)}, ${s.yearLabel}` : undefined;

  return (
    <div className={styles.page}>
      <PageHeader title="Import a syllabus" subtitle={title} breadcrumb={[{ label: 'Syllabus planner', to: planner }, { label: 'Import' }]} />
      <QueryState loading={slot.isLoading} error={slot.error} retry={() => void slot.refetch()} lines={6}>
        {s && target && (
          <>
            {s.status === 'published' ? (
              <Alert tone="info" title="This syllabus is Published. A file can only fill a Draft.">
                Use Edit published syllabus to change it.{' '}
                <Link to={editorPath(schoolId, s.classId, s.subjectId, s.stream)}>Open the syllabus</Link>
              </Alert>
            ) : s.status === 'none' && !s.can.start ? (
              <Alert tone="info">{s.readOnlyReason ?? 'You cannot start a syllabus for this class.'}</Alert>
            ) : (
              <>
                <Stepper steps={STEPS} current={INDEX[step]} />
                {step === 'upload' && (
                  <ImportUpload
                    schoolId={schoolId}
                    target={target}
                    onChecked={(sh, pv) => {
                      setSheet(sh);
                      setPreview(pv);
                      setStep('check');
                    }}
                  />
                )}
                {step === 'check' && sheet && preview && (
                  <ImportCheck
                    schoolId={schoolId}
                    target={target}
                    sheet={sheet}
                    preview={preview}
                    onBack={restart}
                    onDone={(r) => {
                      setResult(r);
                      setStep('done');
                    }}
                  />
                )}
                {step === 'done' && result && (
                  <Card>
                    <div className={styles.stack}>
                      <h2 ref={heading} tabIndex={-1} className={styles.resultHeading}>
                        Import finished
                      </h2>
                      <Alert tone="success">
                        <span className={styles.inline}>
                          <CheckCircle2 size={16} aria-hidden="true" />
                          {result.message}
                        </span>
                      </Alert>
                      <p className={styles.muted}>{`The Draft now holds ${countsText(result.counts)}. Chapters without periods must be filled in before you publish.`}</p>
                      <div className={styles.actions}>
                        {result.errorFile && (
                          <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} onClick={() => result.errorFile && downloadText(result.errorFile.fileName, result.errorFile.csv)}>
                            Download the left-out rows
                          </Button>
                        )}
                        <Button variant="secondary" onClick={restart}>
                          Import another file
                        </Button>
                        <ButtonLink to={editorPath(schoolId, s.classId, s.subjectId, s.stream)}>Open the draft</ButtonLink>
                      </div>
                    </div>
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
