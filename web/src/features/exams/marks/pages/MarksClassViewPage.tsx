import { Printer } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { MarksClassViewDto, MarksClassViewSheetDto, MarksClassViewStudentDto } from '@/api/dto/marks';
import { useExportMarksReportMutation, useGetMarksClassViewQuery } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Badge, Button, ButtonLink, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { MARKS_TEXTS } from '@/domain/marks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { marksProgressPath, markSheetPath, myMarksPath } from '../../marksUi';
import { countOf, newRequestId, shortDate } from '../marksGridUi';
import { num } from '../parts/MarkGrid';
import { FlagChip, StatusChip, TeacherTags } from '../parts/MarksChips';
import { StudentWisePrint } from '../parts/MarksPrintSheets';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import page from '../marks.module.css';
import styles from '../marksBoard.module.css';

type Cell = MarksClassViewStudentDto['cells'][number];

/** What a student's cell for one paper says (MD11): "Not submitted" until every sheet of the paper is submitted, then the total, or AB, or "Left out". */
function CellText({ cell, submitted }: { cell: Cell | undefined; submitted: boolean }) {
  if (!cell || !submitted) return <span className={styles.muted}>Not submitted</span>;
  if (cell.code === 'AB') return <Badge tone="warning">AB (Absent)</Badge>;
  if (cell.leftOut) return <span className={styles.muted}>{MARKS_TEXTS.allLeftOut}</span>;
  if (cell.marks === null) return <span className={styles.muted}>–</span>;
  return (
    <>
      <span className={styles.markMain}>{`${num(cell.marks)} / ${num(cell.max)}`}</span>
      {cell.percent !== null && <span className={styles.markSmall}>{`${num(cell.percent)}%`}</span>}
    </>
  );
}

/** "Maths 63/80" for the phone card of a student. */
function chipText(name: string, cell: Cell | undefined, submitted: boolean): string {
  if (!cell || !submitted) return `${name} not submitted`;
  if (cell.code === 'AB') return `${name} AB`;
  if (cell.leftOut) return `${name} left out`;
  if (cell.marks === null) return `${name} –`;
  return `${name} ${num(cell.marks)}/${num(cell.max)}`;
}

function SheetList({ schoolId, sheets }: { schoolId: string; sheets: MarksClassViewSheetDto[] }) {
  return (
    <ul className={styles.divisionCards} aria-label="Sheets of the division">
      {sheets.map((s) => (
        <li key={s.sheetId} className={styles.sheetCard} aria-label={`${s.subjectName}, ${s.statusLabel}, entered ${s.enteredText}`}>
          <div className={styles.cardHead}>
            <span className={styles.sheetName}>
              {s.subjectName}
              {s.part !== 'whole' && <Badge tone="neutral">{s.partLabel}</Badge>}
            </span>
            <StatusChip status={s.status} label={s.statusLabel} />
          </div>
          <div className={page.tags}>
            {s.teacher && <span>{s.teacher.name}</span>}
            <TeacherTags noTeacher={s.noTeacher} onLeave={s.onLeave} />
          </div>
          <div className={page.tags}>
            <span className={page.small}>{`Entered ${s.enteredText}`}</span>
            {s.flag && <FlagChip flag={s.flag} />}
          </div>
          <div className={page.buttons}>
            <ButtonLink size="sm" variant={s.mine ? 'primary' : 'secondary'} to={markSheetPath(schoolId, s.sheetId)}>
              {s.mine ? 'Enter marks' : 'Open'}
            </ButtonLink>
          </div>
        </li>
      ))}
    </ul>
  );
}

function StudentGrid({ data }: { data: MarksClassViewDto }) {
  const subjectSheets = (subjectId: string) => data.sheets.filter((s) => s.subjectId === subjectId);
  return (
    <>
      <div className={styles.classScroll}>
        <table className={styles.classTable}>
          <caption className="sr-only">{`Marks of ${data.divisionLabel}, student by subject`}</caption>
          <thead>
            <tr>
              <th scope="col" className={styles.stickyRoll}>
                Roll
              </th>
              <th scope="col" className={styles.stickyName}>
                Student
              </th>
              {data.subjects.map((s) => {
                const sheets = subjectSheets(s.subjectId);
                const done = sheets.filter((x) => x.status === 'submitted' || x.status === 'locked').length;
                return (
                  <th key={s.subjectId} scope="col" className={styles.subjectHead}>
                    {s.subjectName}
                    <span className={styles.subHead}>{`out of ${num(s.paperMax)}`}</span>
                    {!s.allSubmitted && sheets.length > 1 && <span className={styles.subHead}>{`${done} of ${sheets.length} submitted`}</span>}
                  </th>
                );
              })}
              <th scope="col">Absent</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((st) => (
              <tr key={st.studentId} className={cn(st.left && styles.leftRow)}>
                <td className={styles.stickyRoll}>{st.roll ?? '–'}</td>
                <th scope="row" className={styles.stickyName}>
                  <span className={styles.markMain}>{st.name}</span>
                  {st.left && <span className={styles.markSmall}>{MARKS_TEXTS.leftOn(shortDate(st.left.on))}</span>}
                </th>
                {data.subjects.map((s, i) => (
                  <td key={s.subjectId}>
                    <CellText cell={st.cells[i]} submitted={s.allSubmitted} />
                  </td>
                ))}
                <td>{st.absentText ? <Badge tone="warning">{st.absentText}</Badge> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={styles.studentCards} aria-label="Marks by student">
        {data.students.map((st) => (
          <li key={st.studentId} className={cn(styles.studentCard, st.left && styles.studentCardLeft)}>
            <strong>{`${st.roll !== null ? `${st.roll}. ` : ''}${st.name}`}</strong>
            {st.left && <span className={styles.markSmall}>{MARKS_TEXTS.leftOn(shortDate(st.left.on))}</span>}
            <div className={styles.chipRow}>
              {data.subjects.map((s, i) => (
                <Badge key={s.subjectId} tone="neutral">
                  {chipText(s.subjectName, st.cells[i], s.allSubmitted)}
                </Badge>
              ))}
              {st.absentText && <Badge tone="warning">{st.absentText}</Badge>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function ClassView({ schoolId, divisionId, data, busy }: { schoolId: string; divisionId: string; data: MarksClassViewDto; busy: boolean }) {
  const toast = useToast();
  const workspace = useAppSelector(selectActiveWorkspace);
  const [, setParams] = useSearchParams();
  const [exportReport, { isLoading: printing }] = useExportMarksReportMutation();
  const exam = data.exam;
  const isTeacher = workspace?.kind === 'school' && workspace.roleKey === 'teacher';
  const back = isTeacher ? { label: 'Marks entry', to: myMarksPath(schoolId, 'tab=division') } : { label: 'Marks entry', to: marksProgressPath(schoolId, exam ? `exam=${exam.id}&class=${data.classId}` : '') };
  const noSubmitted = data.counts.sheets > 0 && data.counts.submitted === 0;

  const print = async () => {
    if (!exam) return;
    try {
      await exportReport({ schoolId, body: { kind: 'student_wise', examId: exam.id, divisionId, format: 'print', clientRequestId: newRequestId() } }).unwrap();
      window.print();
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        <PageHeader
          title={`${data.divisionLabel} marks`}
          subtitle={data.classTeacher ? `Class teacher: ${data.classTeacher.name}.` : 'No class teacher is allocated.'}
          breadcrumb={[back, { label: `${data.divisionLabel} marks` }]}
          actions={
            data.can.print && exam ? (
              <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} loading={printing} disabled={data.students.length === 0} onClick={() => void print()}>
                Print
              </Button>
            ) : undefined
          }
        />
        {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
        {data.exams.length > 1 && exam && (
          <Select
            label="Exam"
            value={exam.id}
            onChange={(e) => setParams((p) => { const n = new URLSearchParams(p); n.set('exam', e.target.value); return n; }, { replace: true })}
            options={data.exams.map((x) => ({ value: x.id, label: `${x.name}, ${x.termName}` }))}
          />
        )}

        {!exam ? (
          <EmptyState title="No marks entry is open for this class right now." />
        ) : (
          <>
            <ul className={styles.cards4} aria-label="Sheets by status">
              <li>
                <div className={styles.count}>
                  <span className={styles.countNumber}>{`${data.counts.submitted} of ${data.counts.sheets}`}</span>
                  <span className={styles.countLabel}>Sheets submitted</span>
                </div>
              </li>
              <li>
                <div className={styles.count}>
                  <span className={styles.countNumber}>{data.counts.draft}</span>
                  <span className={styles.countLabel}>In draft</span>
                </div>
              </li>
              <li>
                <div className={styles.count}>
                  <span className={styles.countNumber}>{data.counts.notStarted}</span>
                  <span className={styles.countLabel}>Not started</span>
                </div>
              </li>
            </ul>

            <section className={page.stack} aria-labelledby="class-sheets">
              <h2 id="class-sheets" className={styles.examTitle}>{`Sheets of ${data.divisionLabel}`}</h2>
              {data.sheets.length === 0 ? <EmptyState title={MARKS_TEXTS.noSheets} /> : <SheetList schoolId={schoolId} sheets={data.sheets} />}
            </section>

            <section className={page.stack} aria-labelledby="class-students">
              <h2 id="class-students" className={styles.examTitle}>Marks of each student</h2>
              {data.students.length === 0 ? (
                <EmptyState title={MARKS_TEXTS.noStudents} />
              ) : (
                <>
                  {noSubmitted && <p className={page.small}>{`No sheet is submitted yet, so no marks show. ${countOf(data.counts.sheets, 'sheet')} to come.`}</p>}
                  <StudentGrid data={data} />
                  <p className={page.small}>Marks show once every sheet of a subject is submitted. Nothing here is shown to parents.</p>
                </>
              )}
            </section>
          </>
        )}
      </div>
      {exam && data.students.length > 0 && <StudentWisePrint data={data} schoolName={workspace?.school?.name ?? ''} />}
    </>
  );
}

/** Flow 15b-1, screen b7 (route `/schools/:schoolId/exams/marks/class/:divisionId`): the sheets of a division and the student-wise grid, read only. */
export function MarksClassViewPage() {
  const { schoolId } = useSchoolArea();
  const { divisionId = '' } = useParams();
  useDocumentTitle('Class marks view');
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetMarksClassViewQuery({ schoolId, divisionId, examId });
  return (
    <div className={page.page}>
      {(!data || isRefused(error)) && <PageHeader title="Class marks view" subtitle="The sheets of one division and the marks of each student, read only." />}
      <MarksQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <ClassView schoolId={schoolId} divisionId={divisionId} data={data} busy={isFetching} />}
      </MarksQueryState>
    </div>
  );
}
