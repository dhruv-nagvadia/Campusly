import type { ProgressDetailDto } from '@/api/dto/syllabusProgress';
import { formatDate } from '@/lib/format';
import { coveredText, planDay, plannedText } from './progressUi';
import styles from './progress.module.css';

/** The A4 subject detail sheet (brief section 6). Hidden on screen, shown by `@media print`. */
export function ProgressDetailSheet({ detail }: { detail: ProgressDetailDto }) {
  const f = detail.figures;
  return (
    <section className={`${styles.printOnly} ${styles.sheet}`} aria-hidden="true">
      <h1 className={styles.sheetTitle}>Subject detail sheet</h1>
      <dl className={styles.sheetFacts}>
        <div>
          <dt>Division and subject</dt>
          <dd>{`${detail.divisionLabel} ${detail.subjectName}${detail.streamLabel ? ` (${detail.streamLabel})` : ''}`}</dd>
        </div>
        <div>
          <dt>Class and year</dt>
          <dd>{`${detail.classLabel}, ${detail.yearLabel}`}</dd>
        </div>
        <div>
          <dt>Teacher</dt>
          <dd>{detail.teacher?.name ?? 'No teacher allotted'}</dd>
        </div>
        <div>
          <dt>Printed on</dt>
          <dd>{formatDate(`${detail.today}T00:00:00`)}</dd>
        </div>
        {f && (
          <>
            <div>
              <dt>Covered</dt>
              <dd>{coveredText(f)}</dd>
            </div>
            <div>
              <dt>Status against the plan</dt>
              <dd>{f.statusLabel}</dd>
            </div>
          </>
        )}
      </dl>
      <table className={styles.sheetTable}>
        <thead>
          <tr>
            <th scope="col">Chapter</th>
            <th scope="col">Planned</th>
            <th scope="col">Completed</th>
            <th scope="col">Ticked by</th>
            <th scope="col">Outcomes</th>
          </tr>
        </thead>
        <tbody>
          {detail.chapters.map((c) => (
            <tr key={c.chapterId}>
              <td>{`${c.number}. ${c.name}${c.excluded ? ' (not for this division)' : ''}`}</td>
              <td>{plannedText(c.plannedStart, c.plannedEnd).replace('Planned ', '')}</td>
              <td>{c.status === 'done' && c.completedOn ? planDay(c.completedOn) : c.status === 'in_progress' ? 'In progress' : '-'}</td>
              <td>{c.completedBy ? `${c.completedBy}${c.completedByKind === 'office' ? ' (office)' : ''}${c.bySubstitute ? ', substitute' : ''}` : '-'}</td>
              <td>{c.outcomes.length > 0 ? c.outcomes.map((o) => `${o.code} ${o.text}`).join('; ') : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
