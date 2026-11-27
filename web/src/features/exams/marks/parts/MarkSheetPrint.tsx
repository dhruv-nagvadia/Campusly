import type { MarkSheetDto } from '@/api/dto/marks';
import { MARKS_TEXTS } from '@/domain/marks';
import { stamp } from '../marksGridUi';
import { num } from './MarkGrid';
import page from '../marks.module.css';
import styles from '../marksSheet.module.css';

/** The A4 sheet of screen b4: names, roll numbers, components, totals and two signature lines. Hidden on screen; the only thing printed. */
export function MarkSheetPrint({ sheet, schoolName }: { sheet: MarkSheetDto; schoolName: string }) {
  const rows = sheet.students.filter((s) => !s.left);
  return (
    <section className={page.printOnly} aria-hidden="true">
      <header className={styles.sheetHead}>
        <span>{schoolName}</span>
        <h1 className={styles.sheetTitle}>{`${sheet.divisionLabel} ${sheet.subjectName}${sheet.part !== 'whole' ? ` (${sheet.partLabel})` : ''}`}</h1>
        <span>{`${sheet.examName}, ${sheet.termName}. ${sheet.statusLabel}, version ${sheet.version}.`}</span>
        <span>{`Teacher: ${sheet.owner ? sheet.owner.name : MARKS_TEXTS.noTeacher}. Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={styles.sheetTable}>
        <thead>
          <tr>
            <th scope="col">Roll</th>
            <th scope="col">Student</th>
            {sheet.components.map((c) => (
              <th key={c.id} scope="col" className={styles.sheetNum}>{`${c.name} (${num(c.max)})`}</th>
            ))}
            <th scope="col" className={styles.sheetNum}>{`Total (${num(sheet.sheetMax)})`}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.studentId}>
              <td>{s.roll ?? ''}</td>
              <td>{`${s.name} (${s.admissionNo})`}</td>
              {s.cells.map((c) => (
                <td key={c.componentId} className={styles.sheetNum}>
                  {c.value === null ? '' : String(c.value)}
                </td>
              ))}
              <td className={styles.sheetNum}>{s.total.leftOut ? MARKS_TEXTS.allLeftOut : s.total.marks === null ? '' : num(s.total.marks)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.signatures}>
        <span className={styles.signature}>Teacher signature</span>
        <span className={styles.signature}>Exam cell signature</span>
      </div>
    </section>
  );
}
