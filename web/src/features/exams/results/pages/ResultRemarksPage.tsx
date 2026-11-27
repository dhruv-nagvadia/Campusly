import { ClipboardList, Lock } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { baseApi } from '@/api/baseApi';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ResultRemarkSetDto, ResultRemarksDto } from '@/api/dto/results';
import { useGetResultRemarksQuery, useSaveResultRemarksMutation } from '@/api/endpoints/results';
import { useAppDispatch } from '@/app/hooks';
import { Alert, Badge, Button, ButtonLink, EmptyState, PageHeader, Select, TextArea, useToast } from '@/components/ui';
import { RESULT_REMARK_CORRECTION_REASON_MAX, RESULT_REMARK_CORRECTION_REASON_MIN, RESULT_STATUS_LABELS, RESULTS_TEXTS } from '@/domain/results';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { examLabel } from '../../marks/marksGridUi';
import { isRefused, ResultsQueryState } from '../parts/ResultsQueryState';
import { ResultsTabs } from '../parts/ResultsTabs';
import { newKey, resultsRemarksPath } from '../resultsUi';
import styles from '../resultRemarks.module.css';

const countOf = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** Flow 15c-1, screen c5 (route `/schools/:schoolId/exams/results/remarks?exam=&division=&subject=`): one short remark per student and subject, under the subject on the result. */
export function ResultRemarksPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Subject remarks');
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const divisionId = params.get('division') ?? undefined;
  const subjectId = params.get('subject') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetResultRemarksQuery({ schoolId, examId, divisionId, subjectId });
  const refused = isRefused(error);
  return (
    <div className={styles.page}>
      <PageHeader title="Subject remarks" subtitle="One short remark per student. Parents read it under the subject on the result." />
      <ResultsTabs schoolId={schoolId} current="remarks" examId={data?.exam?.id ?? examId} />
      <ResultsQueryState loading={isLoading} error={data && !refused ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <RemarksView schoolId={schoolId} data={data} busy={isFetching} />}
      </ResultsQueryState>
    </div>
  );
}

function SetCard({ schoolId, examId, s, on }: { schoolId: string; examId: string; s: ResultRemarkSetDto; on: boolean }) {
  return (
    <li>
      <Link
        to={resultsRemarksPath(schoolId, `exam=${examId}&division=${s.divisionId}&subject=${s.subjectId}`)}
        className={cn(styles.setLink, on && styles.setOn)}
        aria-current={on ? 'true' : undefined}
        replace
      >
        <span className={styles.setName}>{`${s.divisionLabel}, ${s.subjectName}`}</span>
        <span className={styles.small}>{`${s.written} of ${s.students} remarks written`}</span>
        <span className={styles.tags}>
          <Badge tone={s.status === 'published' ? 'success' : 'neutral'}>{s.statusLabel || RESULT_STATUS_LABELS[s.status]}</Badge>
          {s.mine && <Badge tone="accent">Your subject</Badge>}
        </span>
      </Link>
    </li>
  );
}

function RemarksView({ schoolId, data, busy }: { schoolId: string; data: ResultRemarksDto; busy: boolean }) {
  const [, setParams] = useSearchParams();
  const exam = data.exam;
  const marksEntry = `/schools/${schoolId}/exams/marks/mine`;

  if (data.exams.length === 0 || !exam) {
    return (
      <EmptyState icon={ClipboardList} title={RESULTS_TEXTS.noExamLocked} actions={<ButtonLink to={marksEntry} variant="secondary">Go to Marks entry</ButtonLink>}>
        {RESULTS_TEXTS.remarksNotLocked}
      </EmptyState>
    );
  }
  const set = data.set;
  return (
    <div className={cn(styles.part, busy && styles.busy)} aria-busy={busy || undefined}>
      <div className={styles.pick}>
        <Select
          label="Exam"
          value={exam.id}
          onChange={(e) => setParams({ exam: e.target.value }, { replace: true })}
          options={data.exams.map((x) => ({ value: x.id, label: examLabel(x) }))}
        />
      </div>
      {data.sets.length === 0 || !set ? (
        <EmptyState icon={Lock} title={data.readOnlyReason ?? 'You have no subject to write remarks for in this exam.'} actions={<ButtonLink to={marksEntry} variant="secondary">Go to Marks entry</ButtonLink>}>
          Remarks open for a subject when its marks are locked.
        </EmptyState>
      ) : (
        <>
          <section className={styles.stack} aria-labelledby="remark-sets">
            <h2 id="remark-sets" className={styles.sectionTitle}>
              Subjects
            </h2>
            <ul className={styles.sets} aria-label="Subjects with remarks">
              {data.sets.map((s) => (
                <SetCard key={`${s.divisionId}-${s.subjectId}`} schoolId={schoolId} examId={exam.id} s={s} on={s.divisionId === set.divisionId && s.subjectId === set.subjectId} />
              ))}
            </ul>
          </section>
          <RemarkEditor key={`${set.divisionId}-${set.subjectId}-${data.rows.map((r) => `${r.studentId}:${r.writtenAt ?? 0}`).join(',')}`} schoolId={schoolId} examId={exam.id} data={data} set={set} />
        </>
      )}
    </div>
  );
}

/** One set: a box per student, Save (or Save correction with a reason after publishing), every state of the save. */
function RemarkEditor({ schoolId, examId, data, set }: { schoolId: string; examId: string; data: ResultRemarksDto; set: ResultRemarkSetDto }) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const [save, { isLoading: saving }] = useSaveResultRemarksMutation();
  const [drafts, setDrafts] = useState<Record<string, string>>(() => Object.fromEntries(data.rows.map((r) => [r.studentId, r.remark ?? ''])));
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const keyRef = useRef(newKey());
  const canWrite = data.can.write;
  const saved = (id: string): string => data.rows.find((r) => r.studentId === id)?.remark ?? '';
  const changed = data.rows.filter((r) => (drafts[r.studentId] ?? '') !== saved(r.studentId));
  const written = data.rows.filter((r) => (drafts[r.studentId] ?? '').trim() !== '').length;
  const reasonShown = data.correction;

  const setDraft = (id: string, text: string) => {
    setDrafts((d) => ({ ...d, [id]: text }));
    if (fieldErrors[`remarks.${id}`]) setFieldErrors((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== `remarks.${id}`)));
  };

  const submit = async () => {
    setNotice(null);
    const errors: Record<string, string> = {};
    for (const r of changed) {
      if ((drafts[r.studentId] ?? '').length > data.maxChars) errors[`remarks.${r.studentId}`] = `A remark is 1 to ${data.maxChars} characters.`;
    }
    const why = reason.trim();
    if (reasonShown && (why.length < RESULT_REMARK_CORRECTION_REASON_MIN || why.length > RESULT_REMARK_CORRECTION_REASON_MAX)) {
      errors.correctionReason = `Say why you are changing it (${RESULT_REMARK_CORRECTION_REASON_MIN} to ${RESULT_REMARK_CORRECTION_REASON_MAX} characters).`;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {
      const res = await save({
        schoolId,
        body: {
          examId,
          divisionId: set.divisionId,
          subjectId: set.subjectId,
          remarks: changed.map((r) => ({ studentId: r.studentId, text: (drafts[r.studentId] ?? '').trim() })),
          ...(reasonShown ? { correctionReason: why } : {}),
          clientRequestId: keyRef.current,
        },
      }).unwrap();
      keyRef.current = newKey();
      setReason('');
      toast(res.message || RESULTS_TEXTS.remarksSaved(res.saved));
    } catch (e) {
      if (isApiError(e) && e.data.fields) {
        setFieldErrors(e.data.fields);
        setNotice(e.data.message);
      } else {
        setNotice(errorMessage(e));
        // The set changed under the person (published, unlocked): read it again so the boxes and the buttons tell the truth. The typed text stays.
        if (isApiError(e) && e.status === 409) dispatch(baseApi.util.invalidateTags(['Results']));
      }
    }
  };

  const reasonLine = !canWrite ? (data.can.writeReason ?? data.readOnlyReason ?? RESULTS_TEXTS.remarksPublished) : null;

  return (
    <section className={styles.stack} aria-labelledby="remark-set">
      <div className={styles.row}>
        <h2 id="remark-set" className={styles.sectionTitle}>{`${set.divisionLabel}, ${set.subjectName}`}</h2>
        <Badge tone={set.status === 'published' ? 'success' : 'neutral'}>{set.statusLabel || RESULT_STATUS_LABELS[set.status]}</Badge>
      </div>
      <p className={styles.small} role="status">{`${written} of ${set.students} remarks written`}</p>
      {reasonLine && <Alert tone="info">{reasonLine}</Alert>}
      {canWrite && data.correction && <Alert tone="warning">This result is published. A change is saved as a correction with your reason, and the remark shows Corrected.</Alert>}
      {canWrite && !data.correction && <p className={styles.small}>{RESULTS_TEXTS.remarkHint}</p>}
      {notice && <Alert tone="danger">{notice}</Alert>}

      {data.rows.length === 0 ? (
        <EmptyState title={RESULTS_TEXTS.noStudents} />
      ) : (
        <ul className={styles.rows} aria-label={`Remarks for ${set.divisionLabel}, ${set.subjectName}`}>
          {data.rows.map((r) => {
            const text = drafts[r.studentId] ?? '';
            return (
              <li key={r.studentId} className={styles.studentRow}>
                <div className={styles.who}>
                  <span className={styles.name}>{`${r.roll !== null ? `${r.roll}. ` : ''}${r.name}`}</span>
                  {r.codeText && <span className={styles.small}>{r.codeText}</span>}
                  {r.corrected && (
                    <span className={styles.tags}>
                      <Badge tone="info">{RESULTS_TEXTS.remarkCorrected}</Badge>
                      {r.writtenByName && <span className={styles.small}>{r.writtenByName}</span>}
                    </span>
                  )}
                  {!r.corrected && r.writtenByName && r.remark && <span className={styles.small}>{`Written by ${r.writtenByName}`}</span>}
                </div>
                <div className={styles.box}>
                  <TextArea
                    label={`Remark for ${r.name}`}
                    hideLabel
                    rows={2}
                    maxLength={data.maxChars}
                    value={text}
                    onChange={(e) => setDraft(r.studentId, e.target.value)}
                    disabled={!canWrite || saving}
                    error={fieldErrors[`remarks.${r.studentId}`]}
                  />
                  <p className={styles.counter} aria-live="polite">{`${text.length} of ${data.maxChars} characters`}</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canWrite && data.rows.length > 0 && (
        <section className={styles.saveBar} aria-label="Save remarks">
          {reasonShown && (
            <TextArea
              label="Reason for the change"
              helper={`${RESULT_REMARK_CORRECTION_REASON_MIN} to ${RESULT_REMARK_CORRECTION_REASON_MAX} characters. It goes to the corrections log.`}
              rows={2}
              maxLength={RESULT_REMARK_CORRECTION_REASON_MAX}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (fieldErrors.correctionReason) setFieldErrors((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'correctionReason')));
              }}
              disabled={saving}
              error={fieldErrors.correctionReason}
              required
            />
          )}
          <div className={styles.saveButtons}>
            <Button onClick={() => void submit()} loading={saving} disabled={changed.length === 0}>
              {reasonShown ? 'Save correction' : 'Save remarks'}
            </Button>
          </div>
          <p className={styles.small} role="status">
            {changed.length === 0 ? 'Nothing is changed yet.' : `${countOf(changed.length, 'remark')} changed, not saved.`}
          </p>
        </section>
      )}
    </section>
  );
}
