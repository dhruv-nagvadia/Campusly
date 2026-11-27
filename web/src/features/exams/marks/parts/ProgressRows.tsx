import { History, Undo2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MarksProgressDto, MarksSheetRowDto } from '@/api/dto/marks';
import { Badge, Button, ButtonLink, ProgressBar, type Column, DataTable } from '@/components/ui';
import { MARKS_TEXTS } from '@/domain/marks';
import { marksClassViewPath, markSheetPath } from '../../marksUi';
import { stamp } from '../marksGridUi';
import { DeadlineText, FlagChip, StatusChip, TeacherTags } from './MarksChips';
import page from '../marks.module.css';
import styles from '../marksBoard.module.css';

interface Props {
  schoolId: string;
  examId: string;
  rows: MarksSheetRowDto[];
  can: MarksProgressDto['can'];
  /** The year or the school is read only: no Send back. */
  locked: boolean;
  onHistory: (sheetId: string) => void;
  onSendBack: (row: MarksSheetRowDto) => void;
}

const sheetName = (r: MarksSheetRowDto): string => `${r.divisionLabel} ${r.subjectName}`;

/** "62.5% (50 of 80)" is not shown: the average is the percent with the marks in brackets. */
const averageText = (r: MarksSheetRowDto): string => (r.averagePercent === null ? '–' : `${Math.round(r.averagePercent * 10) / 10}%${r.averageMarks !== null ? ` (${Math.round(r.averageMarks * 10) / 10})` : ''}`);

const rowSentence = (r: MarksSheetRowDto): string => `${sheetName(r)}, ${r.teacher ? r.teacher.name : MARKS_TEXTS.noTeacher}, ${r.students === 0 ? 'no students' : `${r.entered} of ${r.students} entered`}, ${r.statusLabel}`;

function SheetCell({ schoolId, examId, row }: { schoolId: string; examId: string; row: MarksSheetRowDto }) {
  return (
    <div className={styles.cellStack}>
      <span className={styles.sheetName}>
        {row.canOpen ? (
          <Link to={marksClassViewPath(schoolId, row.divisionId, `exam=${examId}`)} className={page.link}>
            {row.divisionLabel}
          </Link>
        ) : (
          row.divisionLabel
        )}
        {` ${row.subjectName}`}
        {row.part !== 'whole' && <Badge tone="neutral">{row.partLabel}</Badge>}
      </span>
      {row.partNote && <span className={page.small}>{row.partNote}</span>}
      {row.onBehalf && <Badge tone="info">Entered for the teacher</Badge>}
    </div>
  );
}

function TeacherCell({ row }: { row: MarksSheetRowDto }) {
  return (
    <div className={page.tags}>
      {row.teacher && <span>{row.teacher.name}</span>}
      <TeacherTags noTeacher={row.noTeacher} onLeave={row.onLeave} />
    </div>
  );
}

function EnteredCell({ row }: { row: MarksSheetRowDto }) {
  return (
    <div className={styles.cellStack}>
      <span>{row.students === 0 ? MARKS_TEXTS.noStudents : row.enteredText}</span>
      {row.students > 0 && <ProgressBar value={row.entered} max={row.students} label={`${sheetName(row)} entered`} tone={row.entered === row.students ? 'success' : 'accent'} />}
    </div>
  );
}

function RowActions({ schoolId, row, can, locked, onHistory, onSendBack }: { schoolId: string; row: MarksSheetRowDto; can: Props['can']; locked: boolean; onHistory: Props['onHistory']; onSendBack: Props['onSendBack'] }) {
  return (
    <div className={styles.rowActions}>
      {row.canOpen && (
        <ButtonLink size="sm" variant="secondary" to={markSheetPath(schoolId, row.sheetId)} aria-label={`Open ${sheetName(row)}`}>
          Open
        </ButtonLink>
      )}
      {row.canOpen && (
        <Button size="sm" variant="secondary" iconLeft={<History size={14} aria-hidden="true" />} aria-label={`History of ${sheetName(row)}`} onClick={() => onHistory(row.sheetId)}>
          History
        </Button>
      )}
      {can.sendBack && row.status === 'submitted' && (
        <Button size="sm" variant="secondary" iconLeft={<Undo2 size={14} aria-hidden="true" />} disabled={locked} aria-label={`Send ${sheetName(row)} back`} onClick={() => onSendBack(row)}>
          Send back
        </Button>
      )}
    </div>
  );
}

/** b1: the sheets as a table from 1024 and as cards below. Pending first (the server's order). */
export function ProgressRows({ schoolId, examId, rows, can, locked, onHistory, onSendBack }: Props) {
  const columns: Column<MarksSheetRowDto>[] = [
    { key: 'sheet', header: 'Sheet', cell: (r) => <SheetCell schoolId={schoolId} examId={examId} row={r} /> },
    { key: 'teacher', header: 'Teacher', cell: (r) => <TeacherCell row={r} /> },
    { key: 'entered', header: 'Entered', cell: (r) => <EnteredCell row={r} /> },
    ...(can.seeAverages ? [{ key: 'average', header: 'Average', cell: (r: MarksSheetRowDto) => averageText(r) } satisfies Column<MarksSheetRowDto>] : []),
    { key: 'status', header: 'Status', cell: (r) => <StatusChip status={r.status} label={r.statusLabel} /> },
    ...(can.seeAverages ? [{ key: 'check', header: 'Check', cell: (r: MarksSheetRowDto) => (r.flag ? <FlagChip flag={r.flag} /> : null) } satisfies Column<MarksSheetRowDto>] : []),
    { key: 'deadline', header: 'Deadline', cell: (r) => (r.deadline ? <DeadlineText deadline={r.deadline} overdue={r.overdue} /> : '–') },
    { key: 'actions', header: 'Actions', cell: (r) => <RowActions schoolId={schoolId} row={r} can={can} locked={locked} onHistory={onHistory} onSendBack={onSendBack} /> },
  ];
  return (
    <>
      <div className={page.onlyWide}>
        <DataTable caption="Mark sheets" columns={columns} rows={rows} rowKey={(r) => r.sheetId} />
      </div>
      <ul className={`${styles.sheetCards} ${page.onlyNarrow}`} aria-label="Mark sheets">
        {rows.map((r) => (
          <li key={r.sheetId} className={styles.sheetCard} aria-label={rowSentence(r)}>
            <div className={styles.cardHead}>
              <SheetCell schoolId={schoolId} examId={examId} row={r} />
              <StatusChip status={r.status} label={r.statusLabel} />
            </div>
            <TeacherCell row={r} />
            <EnteredCell row={r} />
            <div className={page.tags}>
              {r.deadline && <DeadlineText deadline={r.deadline} overdue={r.overdue} />}
              {can.seeAverages && r.averagePercent !== null && <span className={page.small}>{`Average ${averageText(r)}`}</span>}
              {r.submittedAt !== null && r.status === 'submitted' && <span className={page.small}>{`Submitted ${stamp(r.submittedAt)}`}</span>}
            </div>
            {can.seeAverages && r.flag && <FlagChip flag={r.flag} showReasons />}
            <RowActions schoolId={schoolId} row={r} can={can} locked={locked} onHistory={onHistory} onSendBack={onSendBack} />
          </li>
        ))}
      </ul>
    </>
  );
}
