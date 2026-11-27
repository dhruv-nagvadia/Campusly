import { useSearchParams } from 'react-router-dom';
import type { MyMarkSheetDto, MyMarksDto, MyMarksExamDto } from '@/api/dto/marks';
import { useGetMyMarksQuery } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Badge, ButtonLink, EmptyState, PageHeader, ProgressBar, Select, Tabs } from '@/components/ui';
import { MARKS_TEXTS } from '@/domain/marks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { marksClassViewPath, marksProgressPath, markSheetPath } from '../../marksUi';
import { countOf, shortDate } from '../marksGridUi';
import { DeadlineText, EntryChip, FlagChip, StatusChip } from '../parts/MarksChips';
import { MarksQueryState } from '../parts/MarksQueryState';
import page from '../marks.module.css';
import styles from '../marksBoard.module.css';

/** The word on the button of one sheet: Enter marks, Continue, Review, or View when nothing can be typed. */
function actionOf(s: MyMarkSheetDto): { label: string; reason: string | null } {
  if (s.status === 'locked' || s.readOnlyReason) return { label: 'View', reason: s.readOnlyReason };
  if (s.status === 'submitted') return { label: 'Review', reason: null };
  if (s.status === 'draft') return { label: 'Continue', reason: null };
  return { label: 'Enter marks', reason: null };
}

const sheetName = (s: MyMarkSheetDto): string => `${s.divisionLabel} ${s.subjectName}`;

function SheetRow({ schoolId, s }: { schoolId: string; s: MyMarkSheetDto }) {
  const action = actionOf(s);
  const noStudents = s.students === 0;
  return (
    <li className={styles.mineRow} aria-label={`${sheetName(s)}, ${noStudents ? 'no students' : `${s.entered} of ${s.students} entered`}, ${s.statusLabel}${s.deadline ? `, deadline ${shortDate(s.deadline)}` : ''}`}>
      <div className={styles.cellStack}>
        <span className={styles.sheetName}>
          {sheetName(s)}
          {s.part !== 'whole' && <Badge tone="neutral">{s.partLabel}</Badge>}
        </span>
        {s.onBehalfLine && <span className={page.small}>{s.onBehalfLine}</span>}
        {s.flag && <FlagChip flag={s.flag} showReasons />}
      </div>
      <div className={styles.cellStack}>
        {noStudents ? (
          <span className={page.small}>{MARKS_TEXTS.noStudents}</span>
        ) : (
          <>
            <span className={page.small}>{`Entered ${s.enteredText}`}</span>
            <ProgressBar value={s.entered} max={s.students} label={`${sheetName(s)} entered`} tone={s.entered === s.students ? 'success' : 'accent'} />
          </>
        )}
      </div>
      <StatusChip status={s.status} label={s.statusLabel} />
      <div className={styles.mineAction}>
        {noStudents ? null : (
          <ButtonLink to={markSheetPath(schoolId, s.sheetId)} variant={action.label === 'View' || action.label === 'Review' ? 'secondary' : 'primary'} aria-label={`${action.label}, ${sheetName(s)}`}>
            {action.label}
          </ButtonLink>
        )}
        {action.reason && <span className={page.small}>{action.reason}</span>}
      </div>
    </li>
  );
}

function ExamSection({ schoolId, exam }: { schoolId: string; exam: MyMarksExamDto }) {
  const allDone = exam.counts.sheets > 0 && exam.counts.submitted + exam.counts.locked === exam.counts.sheets;
  return (
    <section className={styles.examSection} aria-labelledby={`exam-${exam.examId}`}>
      <div className={styles.examHead}>
        <h2 id={`exam-${exam.examId}`} className={styles.examTitle}>{`${exam.examName}, ${exam.termName}`}</h2>
        <div className={styles.examFacts}>
          <EntryChip state={exam.entryState} />
          {exam.deadline && <DeadlineText deadline={exam.deadline} overdue={exam.overdue} />}
          <span className={page.small}>{exam.summary}</span>
        </div>
        {allDone && <p className={page.ok}>All your sheets are submitted.</p>}
      </div>
      <ul className={styles.mineList} aria-label={`Your sheets for ${exam.examName}`}>
        {exam.sheets.map((s) => (
          <SheetRow key={s.sheetId} schoolId={schoolId} s={s} />
        ))}
      </ul>
    </section>
  );
}

function DivisionCards({ schoolId, data }: { schoolId: string; data: MyMarksDto }) {
  return (
    <ul className={styles.divisionCards} aria-label="Your divisions">
      {data.divisions.map((d) => (
        <li key={d.divisionId} className={styles.sheetCard}>
          <strong>{`${d.label}, ${d.role === 'class' ? 'class teacher' : 'co-class teacher'}`}</strong>
          <p className={d.pending > 0 ? page.muted : page.ok}>{d.pending > 0 ? `${countOf(d.pending, 'sheet')} ${d.pending === 1 ? 'is' : 'are'} not submitted` : d.examId ? 'All sheets are submitted.' : 'No marks entry is open for this class.'}</p>
          <div className={page.buttons}>
            <ButtonLink variant="secondary" to={marksClassViewPath(schoolId, d.divisionId, d.examId ? `exam=${d.examId}` : '')}>
              Open class view
            </ButtonLink>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Flow 15b-1, screen b3 (route `/schools/:schoolId/exams/marks/mine`): the teacher's own mark sheets by exam, and the class teacher's divisions. */
export function MyMarksPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Marks entry');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [params, setParams] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const tab = params.get('tab') === 'division' ? 'division' : 'sheets';
  const { data, isLoading, isFetching, error, refetch } = useGetMyMarksQuery({ schoolId, examId });
  const isLeader = workspace?.kind === 'school' && workspace.roleKey !== 'teacher';

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );

  const pendingDivisions = data?.divisions.reduce((n, d) => n + d.pending, 0) ?? 0;
  const hasDivisions = (data?.divisions.length ?? 0) > 0;
  const nothing = data !== undefined && data.exams.length === 0;

  return (
    <div className={page.page}>
      <PageHeader title="Marks entry" subtitle="Your mark sheets for the exams that are open." />
      <MarksQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={isFetching ? page.busy : undefined}>
            <div className={page.stack}>
              {data.readOnlyReason && <Alert tone="warning">{data.readOnlyReason}</Alert>}
              {hasDivisions && (
                <Tabs
                  label="Marks entry"
                  value={tab}
                  onChange={(t) => setParam({ tab: t === 'division' ? 'division' : null })}
                  items={[
                    { id: 'sheets', label: 'My sheets' },
                    { id: 'division', label: 'My division', count: pendingDivisions },
                  ]}
                />
              )}
              {tab === 'division' && hasDivisions ? (
                <div role="tabpanel">
                  <DivisionCards schoolId={schoolId} data={data} />
                </div>
              ) : (
                <div role="tabpanel" className={page.stack}>
                  {data.exams.length > 1 && (
                    <Select
                      label="Exam"
                      value={examId ?? ''}
                      onChange={(e) => setParam({ exam: e.target.value || null })}
                      options={[{ value: '', label: 'All exams' }, ...data.exams.map((x) => ({ value: x.examId, label: `${x.examName}, ${x.termName}` }))]}
                    />
                  )}
                  {nothing ? (
                    data.noAllocation && !hasDivisions ? (
                      <EmptyState title="You do not teach a subject in any division yet.">
                        {isLeader ? (
                          <ButtonLink variant="secondary" to={marksProgressPath(schoolId)}>
                            Open Marks entry progress
                          </ButtonLink>
                        ) : (
                          'Ask the exam cell or the Principal if this is not right.'
                        )}
                      </EmptyState>
                    ) : (
                      <EmptyState title="No marks entry is open right now. You will get a message when it opens.">
                        {isLeader && (
                          <ButtonLink variant="secondary" to={marksProgressPath(schoolId)}>
                            Open Marks entry progress
                          </ButtonLink>
                        )}
                      </EmptyState>
                    )
                  ) : (
                    data.exams.map((x) => <ExamSection key={x.examId} schoolId={schoolId} exam={x} />)
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </MarksQueryState>
    </div>
  );
}
