import type { RegisterDto, RegisterStudentDto } from '@/api/dto/attendance';
import { dateLabel, type DayStatus } from '@/domain/attendance';
import styles from '../register.module.css';

/** The A4 daily sheet of Flow 13b (B2). Hidden on screen, shown by `@media print`. It prints what is saved, not unsaved edits. */
export function DailySheet({ register }: { register: RegisterDto }) {
  const m = register.marked;
  const c = register.counts;
  const by = (status: DayStatus): RegisterStudentDto[] => register.students.filter((s) => s.status === status);
  const sections: { title: string; status: DayStatus }[] = [
    { title: 'Absent', status: 'A' },
    { title: 'Late', status: 'L' },
    { title: 'Half day', status: 'H' },
  ];
  return (
    <section className={`${styles.printOnly} ${styles.sheet}`} aria-hidden="true">
      <h1 className={styles.sheetTitle}>Daily attendance sheet</h1>
      <dl className={styles.sheetFacts}>
        <div>
          <dt>Division</dt>
          <dd>{`${register.label} (${register.classLabel})`}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{dateLabel(register.date)}</dd>
        </div>
        <div>
          <dt>Class teacher</dt>
          <dd>{register.classTeacher ?? '-'}</dd>
        </div>
        <div>
          <dt>Marked by</dt>
          <dd>{m ? `${m.byName} (${m.kindLabel}) at ${m.at}` : 'Not marked'}</dd>
        </div>
        <div>
          <dt>Students</dt>
          <dd>{c.total}</dd>
        </div>
        <div>
          <dt>Present, absent, late, half day, leave</dt>
          <dd>{`${c.present}, ${c.absent}, ${c.late}, ${c.half}, ${c.leave}`}</dd>
        </div>
      </dl>
      {sections.map((sec) => {
        const list = by(sec.status);
        return (
          <div key={sec.status} className={styles.sheetSection}>
            <h2 className={styles.sheetHeading}>{`${sec.title} (${list.length})`}</h2>
            {list.length === 0 ? (
              <p className={styles.small}>None</p>
            ) : (
              <ul className={styles.sheetList}>
                {list.map((s) => (
                  <li key={s.studentId}>
                    {`${s.roll !== null ? `${s.roll}. ` : ''}${s.name}`}
                    {sec.status === 'L' && s.arrivedAt ? `, came at ${s.arrivedAt}` : ''}
                    {s.remark ? `, ${s.remark}` : ''}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
