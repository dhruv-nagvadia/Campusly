import { AlertTriangle, Download, FileText, Printer, Ticket } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { HallTicketRowDto, HallTicketsDto } from '@/api/dto/examSheet';
import { useExportDateSheetMutation, useGenerateHallTicketsMutation, useGetHallTicketsQuery, useLookupHallTicketsQuery } from '@/api/endpoints/examSheet';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, PageHeader, Tabs, TextField, useToast, type Column } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { examsPath } from '../../examsUi';
import { ExamQueryState, isDenied } from '../../parts/ExamQueryState';
import { dateSheetPath, staffTicketPath } from '../sheetUi';
import styles from '../sheet.module.css';

const CSV_BOM = '﻿';

/** Flow 15a-2, screen a10: the hall tickets of a class (made after the date sheet is Sent), the students with missing details and "Preview for". */
export function HallTicketsPage() {
  const { schoolId } = useSchoolArea();
  const { examId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const classId = params.get('class') ?? undefined;
  const { data, isLoading, error, refetch } = useGetHallTicketsQuery({ schoolId, examId, ...(classId ? { classId } : {}) });
  useDocumentTitle(data ? `Hall tickets: ${data.exam.name}` : 'Hall tickets');
  return (
    <div className={styles.page}>
      {(!data || isDenied(error)) && <PageHeader title="Hall tickets" subtitle="One ticket for every student of a class whose date sheet is sent." />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <TicketsView schoolId={schoolId} examId={examId} data={data} onClass={(id) => setParams({ class: id }, { replace: true })} />}
      </ExamQueryState>
    </div>
  );
}

function StatusCell({ r }: { r: HallTicketRowDto }) {
  return (
    <div className={styles.tags}>
      {r.status === 'current' ? <Badge tone="success">{`Version ${r.version}`}</Badge> : <Badge tone="neutral">Not made</Badge>}
      {r.missing.map((m) => (
        <Badge key={m} tone={m.startsWith('Roll') ? 'danger' : 'warning'}>
          <span className={styles.iconWord}>
            <AlertTriangle size={12} aria-hidden="true" />
            {m}
          </span>
        </Badge>
      ))}
    </div>
  );
}

function OpenLink({ schoolId, r }: { schoolId: string; r: HallTicketRowDto }) {
  if (!r.ticketId) return <span className={styles.small}>No ticket yet</span>;
  return (
    <ButtonLink to={staffTicketPath(schoolId, r.ticketId)} size="sm" variant="secondary" iconLeft={<FileText size={14} aria-hidden="true" />} aria-label={`Open the hall ticket of ${r.name}`}>
      Open
    </ButtonLink>
  );
}

function TicketsView({ schoolId, examId, data, onClass }: { schoolId: string; examId: string; data: HallTicketsDto; onClass: (id: string) => void }) {
  const toast = useToast();
  const [generate, generating] = useGenerateHallTicketsMutation();
  const [exportList, exporting] = useExportDateSheetMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const lookup = useLookupHallTicketsQuery({ schoolId, examId, q: q.trim() }, { skip: q.trim().length < 2 });

  const make = async () => {
    setProblem(null);
    try {
      const res = await generate({ schoolId, examId, body: { classIds: [data.classId] } }).unwrap();
      toast(res.message);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };
  const missingCsv = async () => {
    setProblem(null);
    try {
      const res = await exportList({ schoolId, examId, body: { kind: 'missing' } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  const columns: Column<HallTicketRowDto>[] = [
    { key: 'roll', header: 'Roll', cell: (r) => r.roll ?? '' },
    { key: 'name', header: 'Student', cell: (r) => <span className={styles.strong}>{r.name}</span> },
    { key: 'adm', header: 'Admission number', cell: (r) => r.admissionNo },
    { key: 'div', header: 'Division', cell: (r) => r.divisionLabel },
    { key: 'ticket', header: 'Hall ticket', cell: (r) => <StatusCell r={r} /> },
    { key: 'open', header: 'Open', cell: (r) => <OpenLink schoolId={schoolId} r={r} /> },
  ];
  const makeWhy = data.can.generate ? null : (data.readOnlyReason ?? data.notSentText);

  return (
    <>
      <PageHeader
        title="Hall tickets"
        subtitle={`${data.exam.name}, ${data.exam.yearName}. ${data.classLabel}.`}
        breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: data.exam.name, to: dateSheetPath(schoolId, examId, `class=${data.classId}`) }, { label: 'Hall tickets' }]}
        actions={
          <div className={styles.headActions}>
            {data.can.exportList && (
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting.isLoading} onClick={() => void missingCsv()}>
                Export missing details
              </Button>
            )}
            <Button iconLeft={<Ticket size={16} aria-hidden="true" />} loading={generating.isLoading} disabled={!data.can.generate} title={makeWhy ?? undefined} onClick={() => void make()}>
              {`Generate for all ${data.counts.students} students`}
            </Button>
          </div>
        }
      />
      <Tabs label="Classes" items={data.classes.map((c) => ({ id: c.classId, label: c.label, ...(c.sent && c.missing > 0 ? { count: c.missing } : {}) }))} value={data.classId} onChange={onClass} />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {data.notSentText && (
        <Alert
          tone="warning"
          action={
            <ButtonLink to={dateSheetPath(schoolId, examId, `class=${data.classId}`)} size="sm" variant="secondary">
              Open the date sheet
            </ButtonLink>
          }
        >
          {data.notSentText}
        </Alert>
      )}
      {problem && <Alert tone="danger">{problem}</Alert>}

      <ul className={styles.tiles} aria-label="Hall ticket counts">
        <li className={styles.tile}>
          <span className={styles.tileValue}>{data.counts.students}</span>
          <span className={styles.small}>Students</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileValue}>{data.counts.tickets}</span>
          <span className={styles.small}>Tickets made</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileValue}>{data.counts.notMade}</span>
          <span className={styles.small}>Not made yet</span>
        </li>
        <li className={styles.tile}>
          <span className={styles.tileValue}>{data.counts.missing}</span>
          <span className={styles.small}>With a missing detail</span>
        </li>
      </ul>

      {data.can.lookup && (
        <Card title="Preview for">
          <div className={styles.lookup}>
            <TextField label="Admission number or name" type="search" value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} helper="Shows the page the family sees." />
          </div>
          {q.trim().length >= 2 && lookup.data && (
            <ul className={styles.studentCards} aria-label="Matches">
              {lookup.data.matches.length === 0 ? (
                <li className={styles.muted}>No student matches.</li>
              ) : (
                lookup.data.matches.map((m) => (
                  <li key={m.studentId} className={styles.studentCard}>
                    <span className={styles.strong}>{`${m.name} (${m.admissionNo}), ${m.classLabel}`}</span>
                    {m.ticketId && m.ready ? (
                      <Link to={staffTicketPath(schoolId, m.ticketId)}>{`Open the hall ticket of ${m.name}`}</Link>
                    ) : (
                      <span className={styles.small}>{m.text}</span>
                    )}
                  </li>
                ))
              )}
            </ul>
          )}
        </Card>
      )}

      {data.rows.length === 0 ? (
        <EmptyState icon={Ticket} title="No students in this class yet." />
      ) : (
        <>
          <div className={styles.onlyWide}>
            <DataTable caption={`Hall tickets of ${data.classLabel}`} columns={columns} rows={data.rows} rowKey={(r) => r.studentId} />
          </div>
          <ul className={`${styles.studentCards} ${styles.onlyNarrow}`} aria-label={`Hall tickets of ${data.classLabel}`}>
            {data.rows.map((r) => (
              <li key={r.studentId} className={styles.studentCard}>
                <span className={styles.strong}>{r.name}</span>
                <span className={styles.small}>{`Roll ${r.roll ?? 'missing'} · ${r.admissionNo} · ${r.divisionLabel}`}</span>
                <StatusCell r={r} />
                <OpenLink schoolId={schoolId} r={r} />
              </li>
            ))}
          </ul>
        </>
      )}

      {data.missingList.length > 0 && (
        <Card title="Hall tickets with missing details">
          <p className={styles.small}>A missing roll number stops the ticket. A missing photo only shows a warning.</p>
          <ul className={styles.changes} aria-label="Hall tickets with missing details">
            {data.missingList.map((m) => (
              <li key={m.studentId} className={styles.change}>
                <span className={styles.strong}>{`${m.name} (${m.admissionNo}), ${m.classLabel}`}</span>
                <span className={styles.small}>{m.missing.join(', ')}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {data.rows.some((r) => r.generatedAt) && <p className={styles.small}>{`Last made ${formatDateTime(Math.max(...data.rows.map((r) => r.generatedAt ?? 0)))}.`}</p>}
      <p className={styles.small}>
        <Printer size={14} aria-hidden="true" /> Open a ticket to print it. Hall tickets are never held back for fees.
      </p>
    </>
  );
}
