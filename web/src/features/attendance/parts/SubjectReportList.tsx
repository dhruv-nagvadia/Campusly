import type { SubjectCellDto, SubjectReportDto, SubjectReportRowDto } from '@/api/dto/attendancePeriod';
import { Card, DataTable, type Column } from '@/components/ui';
import styles from '../subject.module.css';
import { SubjectPercent } from './SubjectPercent';

const cellOf = (row: SubjectReportRowDto, subjectId: string): SubjectCellDto | undefined => row.cells.find((c) => c.subjectId === subjectId);

const NO_CELL: SubjectCellDto = { subjectId: '', marked: 0, absent: 0, leave: 0, late: 0, percent: '–', state: null };

function Student({ row }: { row: SubjectReportRowDto }) {
  return (
    <span className={styles.cellName}>
      <strong>{row.name}</strong>
      {row.roll !== null && <span className={styles.small}>{`Roll ${row.roll}`}</span>}
    </span>
  );
}

/** The students by subjects: a table from a wide container, one card per student below. */
export function SubjectReportList({ data }: { data: SubjectReportDto }) {
  const columns: Column<SubjectReportRowDto>[] = [
    { key: 'student', header: 'Student', cell: (r) => <Student row={r} /> },
    ...data.subjects.map(
      (s): Column<SubjectReportRowDto> => ({
        key: s.id,
        header: s.name,
        cell: (r) => {
          const c = cellOf(r, s.id) ?? NO_CELL;
          return <SubjectPercent percent={c.percent} state={c.state} counts={c} />;
        },
      }),
    ),
    { key: 'overall', header: 'Overall', cell: (r) => <SubjectPercent percent={r.overall.percent} state={r.overall.state} counts={r.overall} /> },
  ];
  const caption = `Subject-wise attendance of ${data.label ?? 'the division'}, ${data.fromText} to ${data.toText}`;

  return (
    <Card padded={false} title={`${data.label ?? ''}: ${data.rows.length} ${data.rows.length === 1 ? 'student' : 'students'}`}>
      <div className={styles.switcher}>
        <div className={styles.tableWide}>
          <DataTable caption={caption} columns={columns} rows={data.rows} rowKey={(r) => r.studentId} />
        </div>
        <ul className={styles.cardsNarrow} aria-label={caption}>
          {data.rows.map((r) => (
            <li key={r.studentId} className={styles.itemCard}>
              <div className={styles.itemHead}>
                <Student row={r} />
                <span className={styles.overall}>
                  <span className={styles.small}>Overall</span>
                  <SubjectPercent percent={r.overall.percent} state={r.overall.state} counts={r.overall} />
                </span>
              </div>
              <ul className={styles.subjectLines}>
                {data.subjects.map((s) => {
                  const c = cellOf(r, s.id) ?? NO_CELL;
                  return (
                    <li key={s.id} className={styles.subjectLine}>
                      <span className={styles.subjectName}>{s.name}</span>
                      <SubjectPercent percent={c.percent} state={c.state} counts={c} />
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
