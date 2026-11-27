import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { ExamCopyResultDto } from '@/api/dto/exams';
import { useCopyExamsFromYearMutation, useGetExamCopySourcesQuery } from '@/api/endpoints/exams';
import { Alert, Button, Modal, Select, Skeleton } from '@/components/ui';
import { EXAM_TEXTS } from '@/domain/exams';
import { examsPath, formulaPath, gradingPath, newRequestId, plural } from '../examsUi';
import styles from '../examList.module.css';
import page from '../exams.module.css';

interface Props {
  schoolId: string;
  yearId: string;
  yearName: string;
  onClose: () => void;
}

/** a3b: "Copy from last year". Never writes on open or on a change of the source year; Copy exams writes once (same clientRequestId). */
export function ExamCopyDialog({ schoolId, yearId, yearName, onClose }: Props) {
  const sources = useGetExamCopySourcesQuery({ schoolId, yearId });
  const [copy, { isLoading: copying }] = useCopyExamsFromYearMutation();
  const [picked, setPicked] = useState('');
  const [result, setResult] = useState<ExamCopyResultDto | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const resultRef = useRef<HTMLDivElement>(null);
  const list = sources.data?.sources ?? [];
  const source = list.find((s) => s.yearId === picked) ?? list[0];

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const run = async () => {
    if (!source) return;
    setFailure(null);
    try {
      setResult(await copy({ schoolId, body: { sourceYearId: source.yearId, targetYearId: yearId, clientRequestId: requestId.current } }).unwrap());
    } catch (e) {
      setFailure(errorCode(e) === 'NOTHING_TO_COPY' ? 'Nothing new to copy.' : errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={copying}
      title="Copy from last year"
      description={`Copy into ${yearName}. All dates will be empty. Scales and formulas come back as Draft and the Principal marks them Ready.`}
      footer={
        result ? (
          <div className={page.footerButtons}>
            <Button onClick={onClose}>Close</Button>
          </div>
        ) : (
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={onClose} disabled={copying}>
              Cancel
            </Button>
            <Button loading={copying} disabled={!source || !source.canCopy} onClick={() => void run()}>
              Copy exams
            </Button>
          </div>
        )
      }
    >
      <div className={styles.dialogBody}>
        {result ? (
          <div ref={resultRef} tabIndex={-1} role="status" className={styles.dialogBody}>
            <p className={styles.sectionTitle}>{result.message}</p>
            <p className={page.muted}>{`Created ${plural(result.created, 'exam')}, ${plural(result.schemes, 'scale')} and ${plural(result.formulas, 'formula')}.`}</p>
            {result.skipped.length > 0 && (
              <ul className={styles.previewList} aria-label="Skipped">
                {result.skipped.map((s) => (
                  <li key={`${s.name}-${s.reason}`} className={`${styles.previewItem} ${styles.skipped}`}>{`${s.name}: ${s.reason}`}</li>
                ))}
              </ul>
            )}
            <div className={page.row}>
              <Link to={examsPath(schoolId, `year=${yearId}`)} className={page.link} onClick={onClose}>
                Open the exam list
              </Link>
              <Link to={gradingPath(schoolId, `year=${yearId}`)} className={page.link}>
                Grading scales
              </Link>
              <Link to={formulaPath(schoolId, `year=${yearId}`)} className={page.link}>
                Term formula
              </Link>
            </div>
          </div>
        ) : (
          <>
            {sources.isLoading && <Skeleton lines={5} />}
            {sources.error && !sources.isLoading && (
              <Alert
                tone="danger"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void sources.refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(sources.error)}
              </Alert>
            )}
            {sources.data && list.length === 0 && <Alert tone="info">{sources.data.emptyText ?? EXAM_TEXTS.noSourceYear}</Alert>}
            {failure && <Alert tone="danger">{failure}</Alert>}
            {source && (
              <>
                <Select
                  label="Copy from"
                  value={source.yearId}
                  disabled={copying || list.length < 2}
                  onChange={(e) => {
                    setPicked(e.target.value);
                    setFailure(null);
                    requestId.current = newRequestId();
                  }}
                  options={list.map((s) => ({ value: s.yearId, label: `${s.name} (${plural(s.exams, 'exam')})` }))}
                />
                <p className={styles.sectionTitle}>{`${plural(source.exams, 'exam')}, ${plural(source.groups, 'group')}, ${plural(source.schemes, 'scale')}, ${plural(source.formulas, 'formula')}.`}</p>
                {!source.canCopy && source.reason && <Alert tone="info">{source.reason}</Alert>}
                <div className={page.tight}>
                  <p className={styles.sectionTitle}>Classes</p>
                  <ul className={styles.mapGrid} aria-label="Class mapping">
                    {source.classes.map((c) => (
                      <li key={c.from}>{c.to ? `${c.from} to ${c.to}` : `${c.from}: not in ${yearName}, skipped`}</li>
                    ))}
                  </ul>
                  <p className={styles.sectionTitle}>Terms</p>
                  <ul className={styles.mapGrid} aria-label="Term mapping">
                    {source.terms.map((t) => (
                      <li key={t.from}>{t.to ? `${t.from} to ${t.to}` : `${t.from}: skipped`}</li>
                    ))}
                  </ul>
                  <p className={page.small}>Subjects are matched by the subjects of each class. A paper whose subject is not taught in the class is skipped.</p>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
