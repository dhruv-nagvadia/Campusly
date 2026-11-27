import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { ExamGroupOptionDto, ExamPackResultDto, ExamSkippedDto } from '@/api/dto/exams';
import { useApplyExamPackMutation, useGetExamPackPreviewQuery } from '@/api/endpoints/exams';
import { Alert, Button, ButtonLink, Modal, Select, Skeleton } from '@/components/ui';
import { EXAM_TEXTS, EXAM_TYPE_LABELS } from '@/domain/exams';
import { examsPath, formulaPath, gradingPath, newExamPath, newRequestId, plural } from '../examsUi';
import styles from '../examList.module.css';
import page from '../exams.module.css';

interface Props {
  schoolId: string;
  yearId: string;
  groups: ExamGroupOptionDto[];
  initialGroupId?: string;
  onClose: () => void;
}

const skippedOf = (e: unknown): ExamSkippedDto[] => {
  const raw = isApiError(e) ? e.data.details?.skipped : undefined;
  return Array.isArray(raw) ? (raw as ExamSkippedDto[]) : [];
};

function SkippedList({ items }: { items: ExamSkippedDto[] }) {
  if (items.length === 0) return null;
  return (
    <ul className={styles.previewList} aria-label="Skipped">
      {items.map((s) => (
        <li key={`${s.name}-${s.reason}`} className={`${styles.previewItem} ${styles.skipped}`}>{`${s.name}: ${s.reason}`}</li>
      ))}
    </ul>
  );
}

/** a3a: "Use the board pack". Opening it and changing the group write nothing; only Create exams writes, once (same clientRequestId). */
export function ExamPackDialog({ schoolId, yearId, groups, initialGroupId, onClose }: Props) {
  const offered = useMemo(() => groups.filter((g) => !g.noFormalExams && g.classes.some((c) => c.inScope)), [groups]);
  const [groupId, setGroupId] = useState(() => (initialGroupId && offered.some((g) => g.id === initialGroupId) ? initialGroupId : offered.length === 1 ? (offered[0]?.id ?? '') : ''));
  const preview = useGetExamPackPreviewQuery({ schoolId, groupId }, { skip: !groupId });
  const [apply, { isLoading: applying }] = useApplyExamPackMutation();
  const [result, setResult] = useState<ExamPackResultDto | null>(null);
  const [failure, setFailure] = useState<{ message: string; skipped: ExamSkippedDto[]; retry: boolean } | null>(null);
  const requestId = useRef(newRequestId());
  const resultRef = useRef<HTMLDivElement>(null);
  const p = groupId ? preview.data : undefined;

  useEffect(() => {
    if (result) resultRef.current?.focus();
  }, [result]);

  const create = async () => {
    setFailure(null);
    try {
      setResult(await apply({ schoolId, body: { groupId, clientRequestId: requestId.current } }).unwrap());
    } catch (e) {
      const code = errorCode(e);
      if (code === 'ALREADY_EXISTS') setFailure({ message: 'Everything in this list already exists.', skipped: skippedOf(e), retry: false });
      else setFailure({ message: errorMessage(e), skipped: [], retry: code !== 'NO_PACK' && code !== 'YEAR_CLOSED' && code !== 'OUT_OF_SCOPE' });
    }
  };

  const pickGroup = (id: string) => {
    setGroupId(id);
    setFailure(null);
    requestId.current = newRequestId();
  };

  const nothingNew = !!p && p.available && p.counts.create === 0;
  const canCreate = !!p && p.available && p.counts.create > 0 && !preview.isFetching;

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      locked={applying}
      title="Use the board pack"
      description={EXAM_TEXTS.starterNote}
      footer={
        result ? (
          <div className={page.footerButtons}>
            <Button onClick={onClose}>Close</Button>
          </div>
        ) : (
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={onClose} disabled={applying}>
              Cancel
            </Button>
            <Button loading={applying} disabled={!canCreate} onClick={() => void create()}>
              Create exams
            </Button>
          </div>
        )
      }
    >
      <div className={styles.dialogBody}>
        {result ? (
          <div ref={resultRef} tabIndex={-1} role="status" className={styles.dialogBody}>
            <p className={styles.sectionTitle}>{result.message}</p>
            {(result.formulas > 0 || result.schemes > 0) && <p className={page.muted}>{`${plural(result.formulas, 'formula')} and ${plural(result.schemes, 'scale')} added as Draft.`}</p>}
            <SkippedList items={result.skipped} />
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
            <Select
              label="Exam group"
              value={groupId}
              placeholder="Choose an exam group"
              onChange={(e) => pickGroup(e.target.value)}
              disabled={applying || offered.length === 0}
              options={offered.map((g) => ({ value: g.id, label: `${g.name} (${g.board.toUpperCase()})` }))}
              helper={offered.length === 0 ? 'No exam group in your section has formal exams.' : undefined}
            />
            {failure && (
              <Alert
                tone="danger"
                action={
                  failure.retry ? (
                    <Button size="sm" variant="secondary" onClick={() => void create()}>
                      Try again
                    </Button>
                  ) : undefined
                }
              >
                {failure.message}
              </Alert>
            )}
            {failure && <SkippedList items={failure.skipped} />}
            {groupId && preview.isLoading && <Skeleton lines={5} />}
            {groupId && preview.error && !preview.isLoading && (
              <Alert
                tone="danger"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void preview.refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(preview.error)}
              </Alert>
            )}
            {p && !p.available && (
              <Alert
                tone="info"
                action={
                  <ButtonLink size="sm" variant="secondary" to={newExamPath(schoolId, `group=${groupId}`)}>
                    Add exam
                  </ButtonLink>
                }
              >
                {p.unavailableText ?? EXAM_TEXTS.noPack}
              </Alert>
            )}
            {p && p.available && (
              <div className={styles.dialogBody}>
                <p className={styles.sectionTitle}>{`Create ${plural(p.counts.create, 'exam')}, skip ${p.counts.skip}.`}</p>
                {nothingNew && <Alert tone="info">Everything in this list already exists.</Alert>}
                <ul className={styles.previewList} aria-label="Exams to create">
                  {p.exams
                    .filter((x) => x.action === 'create')
                    .map((x) => (
                      <li key={`${x.name}-${x.termNo}`} className={styles.previewItem}>
                        <strong>{x.name}</strong>
                        <span className={page.small}>{[EXAM_TYPE_LABELS[x.type], x.termName ?? `Term ${x.termNo}`, x.classText, `maximum ${x.defaultMax}`, x.componentsText].filter(Boolean).join(' · ')}</span>
                      </li>
                    ))}
                </ul>
                {p.exams.some((x) => x.action === 'skip') && (
                  <ul className={styles.previewList} aria-label="Exams that will be skipped">
                    {p.exams
                      .filter((x) => x.action === 'skip')
                      .map((x) => (
                        <li key={`${x.name}-${x.termNo}-s`} className={`${styles.previewItem} ${styles.skipped}`}>{`${x.name}: ${x.reason ?? 'Skipped.'}`}</li>
                      ))}
                  </ul>
                )}
                {p.formulas.length > 0 && (
                  <>
                    <p className={styles.sectionTitle}>Formulas</p>
                    <ul className={styles.previewList}>
                      {p.formulas.map((f) => (
                        <li key={f.label} className={styles.previewItem}>
                          <span>{`${f.label}: ${f.text}`}</span>
                          <span className={page.small}>{f.action === 'create' ? 'Will be added as Draft.' : 'Already exists.'}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {p.schemes.length > 0 && (
                  <>
                    <p className={styles.sectionTitle}>Grading scales</p>
                    <ul className={styles.previewList}>
                      {p.schemes.map((s) => (
                        <li key={`${s.presetKey}-${s.use}`} className={styles.previewItem}>
                          <span>{`${s.name}: ${s.action === 'create' ? 'will be added' : 'already in this year, will be attached'}`}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
