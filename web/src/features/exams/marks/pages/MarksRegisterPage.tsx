import { Download } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { MarksRegisterCellDto, MarksRegisterDto } from '@/api/dto/marks';
import { useExportMarksReportMutation, useGetMarksRegisterQuery } from '@/api/endpoints/marks';
import { useAppSelector } from '@/app/hooks';
import { Alert, Badge, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { MARKS_TEXTS } from '@/domain/marks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { examLabel, newRequestId, stamp } from '../marksGridUi';
import { num } from '../parts/MarkGrid';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import { MarksMenu } from '../parts/MarksMenu';
import { MarksTabs } from '../parts/MarksTabs';
import page from '../marks.module.css';
import board from '../marksBoard.module.css';
import sheet from '../marksSheet.module.css';
import styles from '../marksLock.module.css';

const BOM = '﻿';

/** Flow 15b-2, screen b12 (route `/schools/:schoolId/exams/marks/register`): the marks of one division, a column per paper with total, grace and grade. */
export function MarksRegisterPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Marks register');
  const workspace = useAppSelector(selectActiveWorkspace);
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const divisionId = params.get('division') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetMarksRegisterQuery({ schoolId, examId, divisionId });

  return (
    <div className={page.page}>
      {(!data || isRefused(error)) && <PageHeader title="Marks register" subtitle="The marks of one division, paper by paper." />}
      {(!data || isRefused(error)) && <MarksTabs schoolId={schoolId} current="register" />}
      <MarksQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <RegisterView schoolId={schoolId} data={data} busy={isFetching} schoolName={workspace?.school?.name ?? ''} />}
      </MarksQueryState>
    </div>
  );
}

function cellText(c: MarksRegisterCellDto): string {
  if (c.code) return c.code;
  if (c.leftOut) return MARKS_TEXTS.allLeftOut;
  return c.total === null ? '' : `${num(c.total)} / ${num(c.max)}`;
}

function RegCell({ cell, pending }: { cell: MarksRegisterCellDto | undefined; pending: boolean }) {
  if (!cell || pending) return <span className={board.muted}>Pending</span>;
  const text = cellText(cell);
  if (!text) return <span className={board.muted}>–</span>;
  return (
    <>
      <span className={cn(board.markMain, cell.belowPass && styles.regBelow)}>{text}</span>
      {cell.percent !== null && !cell.code && <span className={board.markSmall}>{`${num(cell.percent)}%`}</span>}
      {cell.graceText && <span className={styles.regGrace}>{cell.graceText}</span>}
      {cell.grade && !cell.code && <span className={styles.regGrade}>{`Grade ${cell.grade}`}</span>}
      {cell.corrected && <span className={styles.regGrade}>Corrected</span>}
    </>
  );
}

function RegisterView({ schoolId, data, busy, schoolName }: { schoolId: string; data: MarksRegisterDto; busy: boolean; schoolName: string }) {
  const toast = useToast();
  const [, setParams] = useSearchParams();
  const [exportReport, { isLoading: exporting }] = useExportMarksReportMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const { exam } = data;

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );

  const run = async (format: 'csv' | 'print') => {
    if (!exam || !data.divisionId) return;
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind: 'register', examId: exam.id, divisionId: data.divisionId, format, clientRequestId: newRequestId() } }).unwrap();
      if (format === 'csv' && res.csv !== null) {
        downloadText(res.fileName, BOM + res.csv);
        toast(res.message || 'Register exported.');
      } else if (format === 'print') {
        window.print();
      }
    } catch (e) {
      setNotice(errorMessage(e));
    }
  };

  return (
    <>
      <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
        <PageHeader
          title="Marks register"
          subtitle="The marks of one division, paper by paper."
          actions={
            data.can.export && exam && data.divisionId ? (
              <MarksMenu
                label="Export"
                icon={<Download size={16} aria-hidden="true" />}
                loading={exporting}
                items={[
                  { key: 'csv', label: 'Register (CSV)', onSelect: () => void run('csv') },
                  { key: 'print', label: 'Register (print)', disabled: !data.names, onSelect: () => void run('print') },
                ]}
              />
            ) : undefined
          }
        />
        <MarksTabs schoolId={schoolId} current="register" />
        {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
        {notice && <Alert tone="danger">{notice}</Alert>}

        {data.exams.length === 0 || !exam ? (
          <EmptyState title="No marks are open for a register yet.">A register appears once marks entry is open for an exam.</EmptyState>
        ) : (
          <>
            <div className={styles.pickGrid}>
              <Select label="Exam" value={exam.id} onChange={(e) => setParam({ exam: e.target.value, division: null })} options={data.exams.map((x) => ({ value: x.id, label: examLabel(x) }))} />
              <Select
                label="Division"
                value={data.divisionId ?? ''}
                onChange={(e) => setParam({ division: e.target.value })}
                options={data.divisions.map((d) => ({ value: d.id, label: d.label }))}
                disabled={data.divisions.length === 0}
              />
            </div>
            {data.divisionId === null ? (
              <EmptyState title={data.readOnlyReason ?? MARKS_TEXTS.registerNotReady} />
            ) : (
              <>
                <div className={page.row}>
                  {data.locked ? <Badge tone="info">{MARKS_TEXTS.classLocked}</Badge> : <Badge tone="warning">Not locked yet</Badge>}
                  <span className={page.small}>{data.locked ? 'This register is final. A change needs a request the Principal approves.' : 'Marks can still change until the class is locked.'}</span>
                </div>
                {data.pendingText && <Alert tone="info">{data.pendingText}</Alert>}
                {!data.names && <Alert tone="info">{MARKS_TEXTS.registerNoNames}</Alert>}
                {data.names && <Students data={data} />}
                <Summary data={data} />
              </>
            )}
          </>
        )}
      </div>
      {exam && data.names && data.divisionId && <RegisterPrint data={data} schoolName={schoolName} />}
    </>
  );
}

function Students({ data }: { data: MarksRegisterDto }) {
  if (data.rows.length === 0) return <EmptyState title="This division has no students." />;
  return (
    <>
      <div className={cn(board.classScroll, styles.regScroll)}>
        <table className={board.classTable}>
          <caption className="sr-only">{`Marks register of ${data.divisionLabel ?? ''}`}</caption>
          <thead>
            <tr>
              <th scope="col" className={board.stickyRoll}>
                Roll
              </th>
              <th scope="col" className={board.stickyName}>
                Student
              </th>
              {data.papers.map((p) => (
                <th key={p.paperId} scope="col" className={styles.regHead}>
                  {p.subjectName}
                  <span className={board.subHead}>{`out of ${num(p.max)}`}</span>
                </th>
              ))}
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.studentId} className={cn(r.left && board.leftRow)}>
                <td className={board.stickyRoll}>{r.roll ?? '–'}</td>
                <th scope="row" className={board.stickyName}>
                  <span className={board.markMain}>{r.name}</span>
                  {r.left && <span className={board.markSmall}>{r.left.text}</span>}
                </th>
                {data.papers.map((p, i) => (
                  <td key={p.paperId}>
                    <RegCell cell={r.cells[i]} pending={p.pending} />
                  </td>
                ))}
                <td>{r.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={styles.regCards} aria-label="Marks by student">
        {data.rows.map((r) => (
          <li key={r.studentId} className={cn(board.studentCard, r.left && board.studentCardLeft)}>
            <strong>{`${r.roll !== null ? `${r.roll}. ` : ''}${r.name}`}</strong>
            {r.left && <span className={board.markSmall}>{r.left.text}</span>}
            <div className={board.chipRow}>
              {data.papers.map((p, i) => {
                const c = r.cells[i];
                const text = !c || p.pending ? 'Pending' : cellText(c) || '–';
                return (
                  <Badge key={p.paperId} tone={c?.belowPass ? 'danger' : 'neutral'}>
                    {`${p.subjectName} ${text}${c?.graceText ? `, ${c.graceText}` : ''}`}
                  </Badge>
                );
              })}
            </div>
            <span className={page.small}>{r.status}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Summary({ data }: { data: MarksRegisterDto }) {
  if (data.summary.length === 0) return null;
  return (
    <section className={page.stack} aria-label="Class summary by subject">
      <h2 className={styles.sectionTitle}>Class summary</h2>
      <ul className={styles.summaryCards}>
        {data.summary.map((s) => (
          <li key={s.subjectName} className={board.sheetCard}>
            <strong>{s.subjectName}</strong>
            <span className={page.small}>{`${s.students} ${s.students === 1 ? 'student' : 'students'}`}</span>
            <span className={page.small}>{s.average === null ? 'No totals yet' : `Average ${num(s.average)}${s.averagePercent !== null ? ` (${num(s.averagePercent)}%)` : ''}, highest ${s.highest === null ? '–' : num(s.highest)}`}</span>
            <span className={s.belowPass > 0 ? page.danger : page.small}>{`${s.belowPass} below pass`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The A4 landscape register of one division: hidden on screen, the only thing printed. */
function RegisterPrint({ data, schoolName }: { data: MarksRegisterDto; schoolName: string }) {
  return (
    <section className={`${page.printOnly} ${board.landscape}`} aria-hidden="true">
      <header className={sheet.sheetHead}>
        <span>{schoolName}</span>
        <h1 className={sheet.sheetTitle}>{`${data.divisionLabel ?? ''} marks register${data.exam ? `: ${data.exam.name}, ${data.exam.termName}` : ''}`}</h1>
        <span>{`Printed ${stamp(Date.now())}.`}</span>
      </header>
      <table className={board.printTable}>
        <thead>
          <tr>
            <th scope="col">Roll</th>
            <th scope="col">Student</th>
            {data.papers.map((p) => (
              <th key={p.paperId} scope="col" className={board.printNum}>{`${p.subjectName} (${num(p.max)})`}</th>
            ))}
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.studentId}>
              <td>{r.roll ?? ''}</td>
              <td>{r.left ? `${r.name} (${r.left.text})` : r.name}</td>
              {r.cells.map((c, i) => (
                <td key={c.paperId} className={board.printNum}>
                  {data.papers[i]?.pending ? 'Pending' : `${cellText(c)}${c.graceText ? ` ${c.graceText}` : ''}${c.grade && !c.code ? ` ${c.grade}` : ''}`}
                </td>
              ))}
              <td>{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
