import { Link, useNavigate } from 'react-router-dom';
import { UserX } from 'lucide-react';
import type { NowTeachingDto, ProgressRowDto } from '@/api/dto/syllabusProgress';
import { ButtonLink, DataTable, type Column } from '@/components/ui';
import { dayText, divisionSubject, progressDetailPath } from '../progressUi';
import { CoverBar, StatusChip } from './boardStatus';
import type { SortKey } from './boardFilters';
import styles from '../board.module.css';

const byText = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true });
const classOrder = (a: ProgressRowDto, b: ProgressRowDto): number => byText(a.classLabel, b.classLabel) || byText(a.divisionLabel, b.divisionLabel) || byText(a.subjectName, b.subjectName);

/** The server sends rows by lag, largest first; the other orders are done here on the same rows. */
export function sortRows(rows: ProgressRowDto[], sort: SortKey): ProgressRowDto[] {
  if (sort === 'lag') return rows;
  const copy = [...rows];
  if (sort === 'class') return copy.sort(classOrder);
  if (sort === 'teacher') return copy.sort((a, b) => byText(a.teacher.name, b.teacher.name) || classOrder(a, b));
  return copy.sort((a, b) => a.figures.percent - b.figures.percent || classOrder(a, b));
}

function nowText(n: NowTeachingDto): string {
  return `Chapter ${n.number} ${n.name}`;
}

function datesText(n: NowTeachingDto): string | null {
  if (n.plannedStart && n.plannedEnd) return `Planned ${dayText(n.plannedStart)} to ${dayText(n.plannedEnd)}`;
  return 'No dates yet';
}

function Now({ row }: { row: ProgressRowDto }) {
  const f = row.figures;
  if (f.stage === 'revision') return <span>Revision</span>;
  if (f.stage === 'no_chapters' || !f.nowTeaching) return <span className={styles.small}>No chapters to teach.</span>;
  return (
    <span className={styles.cell}>
      <span>{nowText(f.nowTeaching)}</span>
      <span className={styles.small}>{datesText(f.nowTeaching)}</span>
    </span>
  );
}

const lastTick = (row: ProgressRowDto): string => (row.figures.lastTickOn ? `Last tick ${dayText(row.figures.lastTickOn)}` : 'No tick yet');
const plannedText = (row: ProgressRowDto): string => (row.figures.status === 'no_plan' ? 'No dates yet.' : `Planned by now: ${row.figures.plannedByToday} (${row.figures.plannedPercent}%)`);

function Teacher({ row }: { row: ProgressRowDto }) {
  return (
    <span className={styles.cell}>
      <span>{row.teacher.name}</span>
      {row.teacherAway && (
        <span className={styles.away}>
          <UserX size={14} aria-hidden="true" />
          Away today
        </span>
      )}
    </span>
  );
}

const key = (r: ProgressRowDto): string => `${r.divisionId}|${r.subjectId}|${r.stream}`;

interface Props {
  schoolId: string;
  rows: ProgressRowDto[];
  busy: boolean;
}

/** One row per division-subject: a table from 1024 wide, cards below it (both are in the page, CSS shows one). */
export function BoardRows({ schoolId, rows, busy }: Props) {
  const navigate = useNavigate();
  const open = (r: ProgressRowDto) => progressDetailPath(schoolId, r.divisionId, r.subjectId);
  const columns: Column<ProgressRowDto>[] = [
    {
      key: 'subject',
      header: 'Division and subject',
      cell: (r) => (
        <span className={styles.cell}>
          <Link className={styles.rowLink} to={open(r)} onClick={(e) => e.stopPropagation()}>
            {divisionSubject(r)}
          </Link>
          <span className={styles.small}>{r.classLabel}</span>
        </span>
      ),
    },
    { key: 'teacher', header: 'Teacher', cell: (r) => <Teacher row={r} /> },
    { key: 'done', header: 'Chapters done', cell: (r) => <CoverBar name={divisionSubject(r)} done={r.figures.chaptersDone} active={r.figures.chaptersActive} percent={r.figures.percent} plannedText={plannedText(r)} /> },
    {
      key: 'now',
      header: 'Now teaching',
      cell: (r) => (
        <span className={styles.cell}>
          <Now row={r} />
          <span className={styles.small}>{lastTick(r)}</span>
        </span>
      ),
    },
    { key: 'status', header: 'Status', cell: (r) => <StatusChip status={r.figures.status} label={r.figures.statusLabel} /> },
  ];
  return (
    <div aria-busy={busy || undefined} className={busy ? styles.busy : undefined}>
      <div className={styles.tableWide}>
        <DataTable caption="Progress by division and subject" columns={columns} rows={rows} rowKey={key} onRowClick={(r) => navigate(open(r))} />
      </div>
      <ul className={styles.cards} aria-label="Progress by division and subject">
        {rows.map((r) => (
          <li key={key(r)} className={styles.card}>
            <div className={styles.cardHead}>
              <Link className={styles.rowLink} to={open(r)}>
                {divisionSubject(r)}
              </Link>
              <StatusChip status={r.figures.status} label={r.figures.statusLabel} />
            </div>
            <span className={styles.small}>{`${r.classLabel}`}</span>
            <Teacher row={r} />
            <CoverBar name={divisionSubject(r)} done={r.figures.chaptersDone} active={r.figures.chaptersActive} percent={r.figures.percent} plannedText={plannedText(r)} />
            <Now row={r} />
            <span className={styles.small}>{lastTick(r)}</span>
            <ButtonLink size="sm" variant="secondary" to={open(r)} aria-label={`Open details of ${divisionSubject(r)}`}>
              Details
            </ButtonLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
