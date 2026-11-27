import type { MarksClassViewDto, MarksSheetRowDto } from '@/api/dto/marks';
import { MARKS_TEXTS } from '@/domain/marks';
import { shortDate, stamp } from '../marksGridUi';
import { num } from './MarkGrid';
import page from '../marks.module.css';
import sheet from '../marksSheet.module.css';
import styles from '../marksBoard.module.css';

/** b1: the A4 pending list: every sheet that is not submitted, with its teacher and deadline. Hidden on screen; the only thing printed. */
export function PendingPrint({ rows, examName, schoolName }: { rows: MarksSheetRowDto[]; examName: string; schoolName: string }) {
  const pending = rows.filter((r) => r.status === 'not_started' || r.status === 'draft');
  return (
    <section className={page.printOnly} aria-hidden="true">
      <header className={sheet.sheetHead}>
        <span>{schoolName}</span>
        <h1 className={sheet.sheetTitle}>{`${examName}: sheets not submitted`}</h1>
        <span>{`${pending.length} ${pending.length === 1 ? 'sheet is' : 'sheets are'} pending. Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={styles.printTable}>
        <thead>
          <tr>
            <th scope="col">Sheet</th>
            <th scope="col">Teacher</th>
            <th scope="col">Entered</th>
            <th scope="col">Status</th>
            <th scope="col">Deadline</th>
          </tr>
        </thead>
        <tbody>
          {pending.map((r) => (
            <tr key={r.sheetId}>
              <td>{`${r.divisionLabel} ${r.subjectName}${r.part !== 'whole' ? ` (${r.partLabel})` : ''}`}</td>
              <td>{r.teacher ? r.teacher.name + (r.onLeave ? ` (${MARKS_TEXTS.onLeave})` : '') : MARKS_TEXTS.noTeacher}</td>
              <td>{r.enteredText}</td>
              <td>{r.statusLabel}</td>
              <td>{r.deadline ? shortDate(r.deadline) + (r.overdue ? ' (passed)' : '') : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** b7: the A4 landscape student-wise page of one division. Marks of an unsubmitted paper are never printed (MD11). */
export function StudentWisePrint({ data, schoolName }: { data: MarksClassViewDto; schoolName: string }) {
  return (
    <section className={`${page.printOnly} ${styles.landscape}`} aria-hidden="true">
      <header className={sheet.sheetHead}>
        <span>{schoolName}</span>
        <h1 className={sheet.sheetTitle}>{`${data.divisionLabel} marks${data.exam ? `: ${data.exam.name}, ${data.exam.termName}` : ''}`}</h1>
        <span>{`${data.classTeacher ? `Class teacher: ${data.classTeacher.name}. ` : ''}Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={styles.printTable}>
        <thead>
          <tr>
            <th scope="col">Roll</th>
            <th scope="col">Student</th>
            {data.subjects.map((s) => (
              <th key={s.subjectId} scope="col" className={styles.printNum}>{`${s.subjectName} (${num(s.paperMax)})`}</th>
            ))}
            <th scope="col">Absent</th>
          </tr>
        </thead>
        <tbody>
          {data.students.map((st) => (
            <tr key={st.studentId}>
              <td>{st.roll ?? ''}</td>
              <td>{st.left ? `${st.name} (${MARKS_TEXTS.leftOn(shortDate(st.left.on))})` : st.name}</td>
              {st.cells.map((c) => (
                <td key={c.subjectId} className={styles.printNum}>
                  {c.marks === null ? (c.leftOut ? MARKS_TEXTS.allLeftOut : c.code ?? '') : `${num(c.marks)} / ${num(c.max)}`}
                </td>
              ))}
              <td>{st.absentText ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
