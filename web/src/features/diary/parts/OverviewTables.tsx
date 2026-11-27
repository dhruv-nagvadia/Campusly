import { Link, useNavigate } from 'react-router-dom';
import type { HomeworkOverviewDto, HomeworkRowDto, OverviewDivisionRowDto } from '@/api/dto/diary';
import { Badge, DataTable, type Column } from '@/components/ui';
import styles from '../diary.module.css';
import { fullDate, seenText, whenText } from './HomeworkUi';

/** "24/38 submitted" for online homework, "In notebook" for notebook homework, a dash for classwork. */
const submittedText = (r: HomeworkRowDto): string =>
  r.type === 'classwork'
    ? '-'
    : r.online
      ? `${r.submitted}/${r.students} submitted`
      : 'In notebook';
const dueText = (r: HomeworkRowDto): string =>
  r.type === 'classwork'
    ? `Classwork, taught ${r.taughtOn ? fullDate(r.taughtOn) : ''}`
    : r.dueDate
      ? fullDate(r.dueDate)
      : '-';

/** Homework by division and day: one row per division, one column per working day, then Total. The table scrolls inside its own card. */
export function DivisionTable({ data }: { data: HomeworkOverviewDto }) {
  const columns: Column<OverviewDivisionRowDto>[] = [
    {
      key: 'division',
      header: 'Division',
      cell: (r) => (
        <span className={styles.divisionCell}>
          <strong>{r.label}</strong>
          {!r.expected && <span className={styles.small}>Not expected</span>}
        </span>
      ),
    },
    ...data.days.map((d, i) => ({
      key: d.date,
      header: d.label,
      align: 'right' as const,
      cell: (r: OverviewDivisionRowDto) => {
        const n = r.counts[i] ?? 0;
        return n === 0 && r.expected ? (
          <Badge tone="warning">0</Badge>
        ) : (
          <span className={styles.num}>{r.expected || n > 0 ? n : '-'}</span>
        );
      },
    })),
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      cell: (r) => <strong className={styles.num}>{r.total}</strong>,
    },
  ];
  return (
    <DataTable
      caption="Homework by division and day"
      columns={columns}
      rows={data.byDivision}
      rowKey={(r) => r.divisionId}
    />
  );
}

/** Latest homework: a card each below a wide container, a table from it. A row opens the detail. */
export function LatestTable({
  schoolId,
  rows,
  caption,
}: {
  schoolId: string;
  rows: HomeworkRowDto[];
  caption: string;
}) {
  const navigate = useNavigate();
  const open = (id: string) => `/schools/${schoolId}/diary/homework/${id}`;
  const tags = (r: HomeworkRowDto) => (
    <>
      {r.edited && <Badge tone="info">Edited</Badge>}
      {r.status === 'withdrawn' && <Badge tone="neutral">Withdrawn</Badge>}
    </>
  );
  const columns: Column<HomeworkRowDto>[] = [
    { key: 'posted', header: 'Posted on', cell: (r) => whenText(r.postedAt) },
    { key: 'class', header: 'Class', cell: (r) => r.divisionLabel },
    { key: 'subject', header: 'Subject', cell: (r) => r.subjectName },
    {
      key: 'title',
      header: 'Title',
      cell: (r) => (
        <span className={styles.cell}>
          <Link className={styles.titleLink} to={open(r.id)} onClick={(e) => e.stopPropagation()}>
            {r.title}
          </Link>
          <span className={styles.chipRow}>{tags(r)}</span>
        </span>
      ),
    },
    { key: 'teacher', header: 'Teacher', cell: (r) => r.postedBy.name },
    { key: 'due', header: 'Due date', cell: dueText },
    {
      key: 'seen',
      header: 'Seen',
      cell: (r) => (r.seenPercent === null ? '-' : `${r.seenPercent}%`),
    },
    { key: 'submitted', header: 'Submitted', cell: submittedText },
  ];
  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable
          caption={caption}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(open(r.id))}
        />
      </div>
      <ul className={`${styles.cards} ${styles.cardsNarrow}`} aria-label={caption}>
        {rows.map((r) => (
          <li key={r.id} className={styles.card}>
            <div className={styles.cardHead}>
              <Link className={styles.titleLink} to={open(r.id)}>
                {r.title}
              </Link>
              <span
                className={styles.small}
              >{`${r.divisionLabel} · ${r.subjectName} · ${r.postedBy.name}`}</span>
              <span className={styles.small}>{`Posted ${whenText(r.postedAt)}`}</span>
            </div>
            <span className={styles.chipRow}>{tags(r)}</span>
            <p
              className={styles.body}
            >{`${dueText(r)} · ${seenText(r.seenPercent)} · ${submittedText(r)}`}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
