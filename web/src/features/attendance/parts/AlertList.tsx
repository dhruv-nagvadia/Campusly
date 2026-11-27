import type { AlertRowDto } from '@/api/dto/attendanceLeave';
import { Badge, Card, DataTable, type BadgeTone, type Column } from '@/components/ui';
import type { AlertStatus } from '@/domain/attendanceLeave';
import styles from '../alerts.module.css';

const STATUS_TONE: Record<AlertStatus, BadgeTone> = {
  Sent: 'success',
  Queued: 'info',
  Cancelled: 'neutral',
  'Not delivered': 'danger',
};
/** The server calls an unsent alert Queued; the screen says Waiting, like the tile. */
const STATUS_TEXT: Record<AlertStatus, string> = {
  Sent: 'Sent',
  Queued: 'Waiting',
  Cancelled: 'Cancelled',
  'Not delivered': 'Not delivered',
};

export function AlertStatusBadge({ status }: { status: AlertStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_TEXT[status]}</Badge>;
}

interface Props {
  title: string;
  caption: string;
  rows: AlertRowDto[];
  /** The last column is the reason (the Not delivered list). */
  withNote?: boolean;
  hint?: string;
}

const timeHead = (r: AlertRowDto): string =>
  r.status === 'Queued' ? `Due ${r.timeText}` : r.timeText;

/** Alerts as a table on a wide container and as cards below. Read only. */
export function AlertList({ title, caption, rows, withNote, hint }: Props) {
  const columns: Column<AlertRowDto>[] = [
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={styles.cellName}>
          <strong>{r.studentName}</strong>
          <span className={styles.small}>{r.divisionLabel}</span>
        </span>
      ),
    },
    { key: 'guardian', header: 'Guardian', cell: (r) => r.guardianName },
    {
      key: 'mobile',
      header: 'Mobile',
      cell: (r) => <span className={styles.num}>{r.mobile || '-'}</span>,
    },
    { key: 'channel', header: 'Channel', cell: (r) => r.channelLabel ?? '-' },
    { key: 'kind', header: 'Kind', cell: (r) => r.kindLabel },
    { key: 'status', header: 'Status', cell: (r) => <AlertStatusBadge status={r.status} /> },
    { key: 'time', header: 'Time', cell: (r) => <span className={styles.num}>{timeHead(r)}</span> },
    ...(withNote
      ? [
          {
            key: 'note',
            header: 'Reason',
            cell: (r: AlertRowDto) => <span className={styles.note}>{r.note || '-'}</span>,
          },
        ]
      : []),
  ];

  return (
    <Card padded={false} title={title}>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.switcher}>
        <div className={styles.tableWide}>
          <DataTable caption={caption} columns={columns} rows={rows} rowKey={(r) => r.id} />
        </div>
        <ul className={styles.cardsNarrow} aria-label={caption}>
          {rows.map((r) => (
            <li key={r.id} className={styles.itemCard}>
              <div className={styles.itemHead}>
                <span className={styles.cellName}>
                  <strong>{r.studentName}</strong>
                  <span className={styles.small}>{r.divisionLabel}</span>
                </span>
                <AlertStatusBadge status={r.status} />
              </div>
              <span className={styles.note}>{`${r.guardianName}, ${r.mobile || 'no mobile'}`}</span>
              <span
                className={styles.small}
              >{`${r.channelLabel ?? 'No channel'} · ${r.kindLabel} · ${timeHead(r)}`}</span>
              {withNote && r.note && <span className={styles.note}>{r.note}</span>}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
