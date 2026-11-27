import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ExamListItemDto } from '@/api/dto/exams';
import { Badge, DataTable, type Column } from '@/components/ui';
import { EXAM_STATUS_LABELS, EXAM_TYPE_LABELS } from '@/domain/exams';
import { dateRangeText, examSetupPath, STATUS_TONE } from '../examsUi';
import { seatingPath } from '../seating/seatingUi';
import { dateSheetPath, hallTicketsPath } from '../sheet/sheetUi';
import styles from '../examList.module.css';
import page from '../exams.module.css';

const marksText = (e: ExamListItemDto) => (e.marksEntered ? `${e.marksEntered.done} of ${e.marksEntered.of} papers` : 'Not open yet');
const resultsText = (e: ExamListItemDto) => (e.results ? `${e.results.published} of ${e.results.of} classes` : 'Not published');

function NameCell({ schoolId, exam }: { schoolId: string; exam: ExamListItemDto }) {
  return (
    <div className={styles.cellStack}>
      <div className={page.tags}>
        <Link to={examSetupPath(schoolId, exam.id)} className={styles.examName} title={exam.source.text}>
          {exam.name}
        </Link>
        {exam.reopened && <Badge tone="warning">Reopened</Badge>}
      </div>
      {exam.readOnlyReason && <p className={page.small}>{exam.readOnlyReason}</p>}
      {exam.papers > 0 && (
        <p className={page.small}>
          <Link to={dateSheetPath(schoolId, exam.id)} aria-label={`Date sheet of ${exam.name}`}>
            Date sheet
          </Link>
          {' · '}
          <Link to={hallTicketsPath(schoolId, exam.id)} aria-label={`Hall tickets of ${exam.name}`}>
            Hall tickets
          </Link>
          {' · '}
          <Link to={seatingPath(schoolId, `exam=${exam.id}`)} aria-label={`Seating plan of ${exam.name}`}>
            Seating
          </Link>
        </p>
      )}
    </div>
  );
}

function StatusCell({ exam }: { exam: ExamListItemDto }) {
  return (
    <div className={styles.cellStack}>
      <span>
        <Badge tone={STATUS_TONE[exam.status]}>{EXAM_STATUS_LABELS[exam.status]}</Badge>
      </span>
      {!exam.setupReady.ok && exam.setupReady.reasons[0] && (
        <p className={styles.warnLine}>
          <AlertTriangle size={14} aria-hidden="true" />
          <span>{exam.setupReady.reasons[0]}</span>
        </p>
      )}
    </div>
  );
}

/** a1: the exams as a table from 1024 and as cards below. */
export function ExamRows({ schoolId, items }: { schoolId: string; items: ExamListItemDto[] }) {
  const columns: Column<ExamListItemDto>[] = [
    { key: 'name', header: 'Exam', cell: (e) => <NameCell schoolId={schoolId} exam={e} /> },
    { key: 'type', header: 'Type', cell: (e) => EXAM_TYPE_LABELS[e.type] },
    { key: 'term', header: 'Term', cell: (e) => e.termName },
    { key: 'classes', header: 'Classes', cell: (e) => e.classText },
    { key: 'dates', header: 'Dates', cell: (e) => dateRangeText(e.from, e.to) },
    { key: 'max', header: 'Maximum', align: 'right', cell: (e) => e.defaultMax },
    { key: 'counts', header: 'Counts in term as', cell: (e) => e.countsInTerm },
    {
      key: 'progress',
      header: 'Marks and results',
      cell: (e) => (
        <div className={styles.cellStack}>
          <span>{`Marks: ${marksText(e)}`}</span>
          <span className={page.small}>{`Results: ${resultsText(e)}`}</span>
        </div>
      ),
    },
    { key: 'status', header: 'Status', cell: (e) => <StatusCell exam={e} /> },
  ];
  return (
    <>
      <div className={page.onlyWide}>
        <DataTable caption="Exams of the year" columns={columns} rows={items} rowKey={(e) => e.id} />
      </div>
      <ul className={`${styles.cards} ${page.onlyNarrow}`} aria-label="Exams of the year">
        {items.map((e) => (
          <li key={e.id} className={styles.card}>
            <div className={styles.cardHead}>
              <NameCell schoolId={schoolId} exam={e} />
              <Badge tone={STATUS_TONE[e.status]}>{EXAM_STATUS_LABELS[e.status]}</Badge>
            </div>
            <dl className={styles.facts}>
              <dt>Type</dt>
              <dd>{EXAM_TYPE_LABELS[e.type]}</dd>
              <dt>Term</dt>
              <dd>{e.termName}</dd>
              <dt>Classes</dt>
              <dd>{e.classText}</dd>
              <dt>Dates</dt>
              <dd>{dateRangeText(e.from, e.to)}</dd>
              <dt>Maximum</dt>
              <dd>{e.defaultMax}</dd>
              <dt>Counts in term as</dt>
              <dd>{e.countsInTerm}</dd>
              <dt>Marks</dt>
              <dd>{marksText(e)}</dd>
              <dt>Results</dt>
              <dd>{resultsText(e)}</dd>
            </dl>
            {!e.setupReady.ok && e.setupReady.reasons[0] && (
              <p className={styles.warnLine}>
                <AlertTriangle size={14} aria-hidden="true" />
                <span>{e.setupReady.reasons[0]}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
