import { CalendarClock, DoorOpen, Download, Send, Sparkles, Ticket } from 'lucide-react';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { DateSheetDto, DateSheetSuggestClassDto } from '@/api/dto/examSheet';
import { useExportDateSheetMutation, useGetDateSheetQuery } from '@/api/endpoints/examSheet';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Tabs, useToast } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { examsPath } from '../../examsUi';
import { seatingPath } from '../../seating/seatingUi';
import { ExamQueryState, isDenied } from '../../parts/ExamQueryState';
import { DateSheetEditor } from '../parts/DateSheetEditor';
import { PostponeDialog, SuggestDialog } from '../parts/DateSheetDialogs';
import { SendDateSheetDialog } from '../parts/SendDateSheetDialog';
import { SyllabusDrawer } from '../parts/SyllabusDrawer';
import { familiesText, hallTicketsPath, SHEET_TONE, sheetWord, stampText } from '../sheetUi';
import styles from '../sheet.module.css';

const CSV_BOM = '﻿';

/**
 * Flow 15a-2, screen a7 (with the dialogs a8 and the drawer a9): the date sheet of one class of an exam. The address keeps the choices:
 * `?class=<classId>&dialog=send|postpone|suggest&paper=<paperId>`.
 */
export function DateSheetPage() {
  const { schoolId } = useSchoolArea();
  const [params, setParams] = useSearchParams();
  const { examId = '' } = useParams();
  return <DateSheetBody schoolId={schoolId} examId={examId} params={params} setParams={setParams} />;
}

interface BodyProps {
  schoolId: string;
  examId: string;
  params: URLSearchParams;
  setParams: ReturnType<typeof useSearchParams>[1];
}

export function DateSheetBody({ schoolId, examId, params, setParams }: BodyProps) {
  const classId = params.get('class') ?? undefined;
  const { data, isLoading, error, refetch } = useGetDateSheetQuery({ schoolId, examId, ...(classId ? { classId } : {}) });
  useDocumentTitle(data ? `Date sheet: ${data.exam.name}` : 'Date sheet');
  const setParam = (changes: Record<string, string | null>, replace = true) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace },
    );
  return (
    <div className={styles.page}>
      {(!data || isDenied(error)) && <PageHeader title="Date sheet" subtitle="The dates, times and syllabus of an exam, class by class." />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <SheetView schoolId={schoolId} examId={examId} data={data} params={params} setParam={setParam} />}
      </ExamQueryState>
    </div>
  );
}

function SheetView({ schoolId, examId, data, params, setParam }: { schoolId: string; examId: string; data: DateSheetDto; params: URLSearchParams; setParam: (c: Record<string, string | null>, replace?: boolean) => void }) {
  const toast = useToast();
  const [exportSheet, exporting] = useExportDateSheetMutation();
  const [exportError, setExportError] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ rows: DateSheetSuggestClassDto['rows']; allowTwo: boolean; n: number } | null>(null);
  const dialog = params.get('dialog');
  const paperId = params.get('paper');
  const pub = data.publication;
  const label = (c: DateSheetDto['classes'][number]) => c.label;

  const download = async (kind: 'datesheet' | 'changes') => {
    setExportError(null);
    try {
      const res = await exportSheet({ schoolId, examId, body: { kind, classId: data.classId } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setExportError(errorMessage(e));
    }
  };

  const signature = `${data.classId}:${pub.version}:${pub.allowTwo}:${data.rows.map((r) => `${r.paperId}${r.date}${r.start}${r.end}${r.reporting}${r.room}`).join('|')}:${applied?.n ?? 0}`;
  const sendWhy = data.sendReason ?? (!data.can.send ? data.readOnlyReason : null);

  return (
    <>
      <PageHeader
        title="Date sheet"
        subtitle={`${data.exam.name}, ${data.exam.termName}. ${data.exam.yearName}.`}
        breadcrumb={[{ label: 'Exams', to: examsPath(schoolId, `year=${data.exam.yearId}`) }, { label: data.exam.name }]}
        actions={
          <div className={styles.headActions}>
            {data.can.exportList && (
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting.isLoading} onClick={() => void download('datesheet')}>
                Export CSV
              </Button>
            )}
            {data.can.tickets && (
              <ButtonLink to={hallTicketsPath(schoolId, examId, `class=${data.classId}`)} variant="secondary" iconLeft={<Ticket size={16} aria-hidden="true" />}>
                Hall tickets
              </ButtonLink>
            )}
            <ButtonLink to={seatingPath(schoolId, `exam=${examId}`)} variant="secondary" iconLeft={<DoorOpen size={16} aria-hidden="true" />}>
              Seating
            </ButtonLink>
            <Button variant="secondary" iconLeft={<CalendarClock size={16} aria-hidden="true" />} disabled={!data.can.postpone} title={data.can.postpone ? undefined : (data.readOnlyReason ?? undefined)} onClick={() => setParam({ dialog: 'postpone' })}>
              Postpone a day
            </Button>
            <Button variant="secondary" iconLeft={<Sparkles size={16} aria-hidden="true" />} disabled={!data.can.suggest} title={data.can.suggest ? undefined : (data.readOnlyReason ?? undefined)} onClick={() => setParam({ dialog: 'suggest' })}>
              Suggest dates
            </Button>
            <Button iconLeft={<Send size={16} aria-hidden="true" />} disabled={!data.can.send} title={data.can.send ? undefined : (sendWhy ?? undefined)} onClick={() => setParam({ dialog: 'send' })}>
              Send to families
            </Button>
          </div>
        }
      />
      {data.noSheetText ? (
        <EmptyState icon={CalendarClock} title={data.noSheetText} actions={<ButtonLink to={examsPath(schoolId, `year=${data.exam.yearId}`)} variant="secondary">Back to exams</ButtonLink>} />
      ) : (
        <>
          <Tabs
            label="Classes"
            items={data.classes.map((c) => ({ id: c.classId, label: label(c) }))}
            value={data.classId}
            onChange={(id) => {
              setApplied(null);
              setParam({ class: id });
            }}
          />
          <div className={styles.classLine}>
            <Badge tone={SHEET_TONE[pub.status]}>{sheetWord(pub.status, pub.version)}</Badge>
            {pub.sentLine && <p className={styles.small}>{pub.sentLine}</p>}
            {pub.families !== null && pub.status === 'sent' && <p className={styles.small}>{`${familiesText(pub.families)} told.`}</p>}
            {data.classes.find((c) => c.classId === data.classId)?.failed ? <Badge tone="danger">{`${data.classes.find((c) => c.classId === data.classId)?.failed} to fix`}</Badge> : null}
          </div>
          {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
          {data.banner && <Alert tone="warning">{data.banner}</Alert>}
          {data.can.edit && data.sendReason && pub.status !== 'sent' && <Alert tone="info">{data.sendReason}</Alert>}
          {pub.shortNoticeReason && <Alert tone="info">{`Sent with short notice: ${pub.shortNoticeReason}`}</Alert>}
          {exportError && <Alert tone="danger">{exportError}</Alert>}
          {data.rows.length === 0 ? (
            <EmptyState icon={CalendarClock} title="This class has no papers in the exam yet.">
              Add the subjects in the exam setup first.
            </EmptyState>
          ) : (
            <DateSheetEditor key={signature} schoolId={schoolId} examId={examId} data={data} applied={applied} onSyllabus={(id) => setParam({ paper: id })} />
          )}
          <Card
            title="Changes sent"
            actions={
              data.can.exportList && data.changes.length > 0 ? (
                <Button size="sm" variant="secondary" iconLeft={<Download size={14} aria-hidden="true" />} onClick={() => void download('changes')}>
                  Export
                </Button>
              ) : undefined
            }
          >
            {data.changes.length === 0 ? (
              <p className={styles.muted}>No change has been sent for this class.</p>
            ) : (
              <ul className={styles.changes} aria-label="Changes sent">
                {data.changes.map((c) => (
                  <li key={c.id} className={styles.change}>
                    <p className={styles.strong}>{c.text}</p>
                    <div className={styles.tags}>
                      {c.urgent && <Badge tone="danger">Urgent</Badge>}
                      <Badge tone="neutral">{`Version ${c.version}`}</Badge>
                      {c.ticketVersion !== null && <Badge tone="info">{`Hall tickets version ${c.ticketVersion}`}</Badge>}
                    </div>
                    <p className={styles.small}>{`${c.by}, ${stampText(c.at)}. ${familiesText(c.families)} told.${c.reason ? ` Reason: ${c.reason}` : ''}`}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
      <SendDateSheetDialog schoolId={schoolId} examId={examId} classId={data.classId} open={dialog === 'send'} onClose={() => setParam({ dialog: null })} />
      <PostponeDialog schoolId={schoolId} examId={examId} open={dialog === 'postpone'} onClose={() => setParam({ dialog: null })} />
      <SuggestDialog
        schoolId={schoolId}
        examId={examId}
        classId={data.classId}
        open={dialog === 'suggest'}
        onClose={() => setParam({ dialog: null })}
        onUse={(rows, allowTwo) => setApplied({ rows, allowTwo, n: (applied?.n ?? 0) + 1 })}
      />
      <SyllabusDrawer schoolId={schoolId} examId={examId} paperId={paperId} onClose={() => setParam({ paper: null })} />
    </>
  );
}
