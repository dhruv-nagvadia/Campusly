import type { CoverageReportDto, CoverageTotalDto, NoTeacherRowDto, ProgressRowDto } from '@/api/dto/syllabusProgress';
import { dayText, divisionSubject, stamp } from '../progressUi';
import { StatusText } from './boardStatus';
import styles from '../report.module.css';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });

/** Rows grouped by class in the order of the class totals; inside a class by division, then subject. */
export function groupByClass(report: CoverageReportDto): { total: CoverageTotalDto; rows: ProgressRowDto[] }[] {
  const groups = report.classTotals.map((total) => ({
    total,
    rows: report.rows.filter((r) => r.classId === total.classId).sort((a, b) => byText(a.divisionLabel, b.divisionLabel) || byText(a.subjectName, b.subjectName)),
  }));
  const known = new Set(report.classTotals.map((t) => t.classId));
  const loose = report.rows.filter((r) => !known.has(r.classId));
  if (loose.length > 0) groups.push({ total: { classId: null, label: 'Other', rows: loose.length, chaptersDone: 0, chaptersActive: 0, percent: 0, plannedByToday: 0, plannedPercent: 0, behind: 0 }, rows: loose });
  return groups.filter((g) => g.rows.length > 0);
}

const nowText = (r: ProgressRowDto): string => {
  const n = r.figures.nowTeaching;
  if (r.figures.stage === 'revision') return 'Revision';
  return n ? `Chapter ${n.number} ${n.name}` : '-';
};
const lagText = (r: ProgressRowDto): string => (r.figures.status === 'no_plan' ? '-' : String(r.figures.lag));
const plannedCell = (r: ProgressRowDto): string => (r.figures.status === 'no_plan' ? '-' : `${r.figures.plannedByToday}`);
const plannedPct = (r: ProgressRowDto): string => (r.figures.status === 'no_plan' ? '-' : `${r.figures.plannedPercent}%`);
const key = (r: ProgressRowDto): string => `${r.divisionId}|${r.subjectId}|${r.stream}`;

function Head() {
  return (
    <thead>
      <tr>
        <th scope="col">Division and subject</th>
        <th scope="col">Teacher</th>
        <th scope="col">Chapters done</th>
        <th scope="col" className={styles.num}>
          Covered
        </th>
        <th scope="col" className={styles.num}>
          Planned by now
        </th>
        <th scope="col" className={styles.num}>
          Planned
        </th>
        <th scope="col" className={styles.num}>
          Lag
        </th>
        <th scope="col">Status</th>
        <th scope="col">Now teaching</th>
      </tr>
    </thead>
  );
}

function TotalRow({ t }: { t: CoverageTotalDto }) {
  return (
    <tr className={styles.totalRow}>
      <th scope="row" colSpan={2}>{`${t.label} total (${t.rows} ${t.rows === 1 ? 'row' : 'rows'})`}</th>
      <td>{`${t.chaptersDone} of ${t.chaptersActive}`}</td>
      <td className={styles.num}>{`${t.percent}%`}</td>
      <td className={styles.num}>{t.plannedByToday}</td>
      <td className={styles.num}>{`${t.plannedPercent}%`}</td>
      <td className={styles.num} />
      <td colSpan={2}>{t.behind === 0 ? 'None behind by 2 or more' : `${t.behind} behind by 2 or more`}</td>
    </tr>
  );
}

function TotalCard({ t }: { t: CoverageTotalDto }) {
  return (
    <li className={`${styles.card} ${styles.totalCard}`}>
      <span className={styles.cardTitle}>{`${t.label} total (${t.rows} ${t.rows === 1 ? 'row' : 'rows'})`}</span>
      <span>{`${t.chaptersDone} of ${t.chaptersActive} chapters (${t.percent}%)`}</span>
      <span className={styles.small}>{`Planned by now: ${t.plannedByToday} (${t.plannedPercent}%)`}</span>
      <span className={styles.small}>{t.behind === 0 ? 'None behind by 2 or more' : `${t.behind} behind by 2 or more`}</span>
    </li>
  );
}

function RowCard({ r }: { r: ProgressRowDto }) {
  const f = r.figures;
  return (
    <li className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.cardTitle}>{divisionSubject(r)}</span>
        <StatusText status={f.status} label={f.statusLabel} />
      </div>
      <span className={styles.small}>{r.teacher.name}</span>
      <span>{`${f.chaptersDone} of ${f.chaptersActive} chapters (${f.percent}%)`}</span>
      <span className={styles.small}>{f.status === 'no_plan' ? 'No dates yet.' : `Planned by now: ${f.plannedByToday} (${f.plannedPercent}%), lag ${f.lag}`}</span>
      <span className={styles.small}>{`Now: ${nowText(r)}`}</span>
    </li>
  );
}

function ClassBlock({ total, rows }: { total: CoverageTotalDto; rows: ProgressRowDto[] }) {
  return (
    <section className={styles.classBlock} aria-label={total.label}>
      <h3 className={styles.heading}>{total.label}</h3>
      <div className={styles.tableWide}>
        <table className={styles.table}>
          <caption className="sr-only">{`Coverage, ${total.label}`}</caption>
          <Head />
          <tbody>
            {rows.map((r) => (
              <tr key={key(r)}>
                <th scope="row" className={styles.rowHead}>
                  {divisionSubject(r)}
                </th>
                <td>{r.teacher.name}</td>
                <td>{`${r.figures.chaptersDone} of ${r.figures.chaptersActive}`}</td>
                <td className={styles.num}>{`${r.figures.percent}%`}</td>
                <td className={styles.num}>{plannedCell(r)}</td>
                <td className={styles.num}>{plannedPct(r)}</td>
                <td className={styles.num}>{lagText(r)}</td>
                <td>
                  <StatusText status={r.figures.status} label={r.figures.statusLabel} />
                </td>
                <td>{nowText(r)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <TotalRow t={total} />
          </tfoot>
        </table>
      </div>
      <ul className={styles.cards} aria-label={`Coverage, ${total.label}`}>
        {rows.map((r) => (
          <RowCard key={key(r)} r={r} />
        ))}
        <TotalCard t={total} />
      </ul>
    </section>
  );
}

function NoTeacher({ rows }: { rows: NoTeacherRowDto[] }) {
  if (rows.length === 0) return null;
  return (
    <section className={styles.classBlock} aria-label="No teacher allotted">
      <h3 className={styles.heading}>No teacher allotted</h3>
      <p className={styles.small}>Left out of the figures above until a teacher is allotted.</p>
      <ul className={styles.noTeacher}>
        {rows.map((r) => (
          <li key={`${r.divisionId}|${r.subjectId}|${r.stream}`}>{`${divisionSubject(r)}, ${r.classLabel}: ${r.datedChapters} of ${r.chapters} chapters have dates.`}</li>
        ))}
      </ul>
    </section>
  );
}

/** The coverage report as an A4 landscape sheet: header facts, a block per class with its total, the school total, the subjects with no teacher. */
export function ReportSheet({ report }: { report: CoverageReportDto }) {
  return (
    <article className={styles.sheet} aria-label="Syllabus coverage report">
      <div className={styles.school}>
        <p className={styles.schoolName}>{report.schoolName}</p>
        <h2 className={styles.title}>Syllabus coverage report</h2>
      </div>
      <dl className={styles.facts}>
        <div className={styles.fact}>
          <dt>Academic year</dt>
          <dd>{report.yearLabel}</dd>
        </div>
        <div className={styles.fact}>
          <dt>As of</dt>
          <dd>{dayText(report.asOf)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Prepared by</dt>
          <dd>{`${report.generatedBy}, ${stamp(report.generatedAt)}`}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Filters</dt>
          <dd>{report.filterLines.length === 0 ? 'None' : report.filterLines.join('; ')}</dd>
        </div>
      </dl>
      {groupByClass(report).map((g) => (
        <ClassBlock key={g.total.classId ?? 'other'} total={g.total} rows={g.rows} />
      ))}
      {report.rows.length > 0 && (
        <section className={styles.classBlock} aria-label="Whole school">
          <h3 className={styles.heading}>Whole school</h3>
          <div className={styles.tableWide}>
            <table className={styles.table}>
              <caption className="sr-only">Coverage, whole school</caption>
              <tbody>
                <TotalRow t={report.total} />
              </tbody>
            </table>
          </div>
          <ul className={styles.cards} aria-label="Coverage, whole school">
            <TotalCard t={report.total} />
          </ul>
        </section>
      )}
      <NoTeacher rows={report.noTeacher} />
      <p className={styles.foot}>Printed from Campusly</p>
    </article>
  );
}
