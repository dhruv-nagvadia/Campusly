import type { HomeworkDetailDto, HomeworkStudentRowDto } from '@/api/dto/diary';
import { Badge, Button, DataTable, type Column } from '@/components/ui';
import { dayMonth } from '@/domain/diary';
import { formatTime } from '@/lib/format';
import styles from '../diary.module.css';
import { istToday, SUBMISSION_LABEL, SUBMISSION_TONE } from './HomeworkUi';

/** "Seen by Nirav Sharma, 20 Oct" or "Not seen". */
export function seenLine(r: HomeworkStudentRowDto): string {
  if (!r.seen) return 'Not seen';
  const d = r.seenAt ? istToday(r.seenAt) : null;
  return `Seen${r.seenBy ? ` by ${r.seenBy}` : ''}${d ? `, ${dayMonth(d)}` : ''}`;
}

function WorkState({ row }: { row: HomeworkStudentRowDto }) {
  const s = row.submission;
  if (!s) return <Badge tone="neutral">Not submitted</Badge>;
  return (
    <span className={styles.status}>
      <span className={styles.chipRow}>
        <Badge tone={SUBMISSION_TONE[s.status]}>{SUBMISSION_LABEL[s.status]}</Badge>
        {s.late && <Badge tone="warning">Late</Badge>}
      </span>
      <span
        className={styles.small}
      >{`${s.fileCount} ${s.fileCount === 1 ? 'file' : 'files'}, ${formatTime(s.submittedAt)}`}</span>
      {s.remark && <span className={styles.small}>{s.remark}</span>}
    </span>
  );
}

interface Props {
  data: HomeworkDetailDto;
  rows: HomeworkStudentRowDto[];
  onOpen: (studentId: string) => void;
}

/** The roll list: a card each below a wide container, a table from it. A row with work opens the review drawer. */
export function HomeworkRoll({ data, rows, onOpen }: Props) {
  const online = data.online && data.type === 'homework';
  const open = (r: HomeworkStudentRowDto) =>
    r.submission ? (
      <Button size="sm" variant="secondary" onClick={() => onOpen(r.studentId)}>
        {data.can.review ? 'Review' : 'View'}
        <span className="sr-only">{` ${r.name}'s work`}</span>
      </Button>
    ) : null;

  const columns: Column<HomeworkStudentRowDto>[] = [
    {
      key: 'roll',
      header: 'Roll',
      cell: (r) => <span className={styles.num}>{r.roll ?? '-'}</span>,
      width: '8%',
    },
    { key: 'name', header: 'Student', cell: (r) => <span className={styles.cell}>{r.name}</span> },
    {
      key: 'seen',
      header: 'Seen',
      cell: (r) => <span className={styles.cell}>{seenLine(r)}</span>,
    },
    ...(online
      ? [
          {
            key: 'work',
            header: 'Work',
            cell: (r: HomeworkStudentRowDto) => <WorkState row={r} />,
          },
          { key: 'open', header: 'Open', cell: open, align: 'right' as const },
        ]
      : []),
  ];

  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable
          caption="Students who could see this homework"
          columns={columns}
          rows={rows}
          rowKey={(r) => r.studentId}
        />
      </div>
      <ul
        className={`${styles.stack} ${styles.cardsNarrow} ${styles.plainList}`}
        aria-label="Students who could see this homework"
      >
        {rows.map((r) => (
          <li key={r.studentId} className={styles.card}>
            <div className={styles.cardHead}>
              <strong className={styles.cell}>{`${r.roll ?? '-'}. ${r.name}`}</strong>
              <span className={styles.small}>{seenLine(r)}</span>
            </div>
            {online && <WorkState row={r} />}
            {online && open(r) && <div className={styles.actionRow}>{open(r)}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
