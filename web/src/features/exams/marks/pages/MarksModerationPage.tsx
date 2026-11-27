import { Download } from 'lucide-react';
import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { MarksGraceHistoryDto, MarksModerationDto, MarksModerationLineDto } from '@/api/dto/marks';
import { useExportMarksReportMutation, useGetMarksModerationQuery } from '@/api/endpoints/marks';
import { Alert, Badge, Button, Checkbox, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { MARKS_TEXTS } from '@/domain/marks';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { newRequestId, stamp } from '../marksGridUi';
import { GiveGraceDialog, RemoveGraceDialog } from '../parts/GraceDialogs';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import { MarksTabs } from '../parts/MarksTabs';
import page from '../marks.module.css';
import board from '../marksBoard.module.css';
import styles from '../marksLock.module.css';

const BOM = '﻿';

/** Flow 15b-2, screen b11 (route `/schools/:schoolId/exams/marks/moderation`): grace marks for papers a few marks under the pass mark, on a locked class. */
export function MarksModerationPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Grace marks');
  const [params] = useSearchParams();
  const examId = params.get('exam') ?? undefined;
  const classId = params.get('class') ?? undefined;
  const { data, isLoading, isFetching, error, refetch } = useGetMarksModerationQuery({ schoolId, examId, classId });

  return (
    <div className={page.page}>
      {(!data || isRefused(error)) && <PageHeader title="Grace marks" subtitle="Give a few marks to papers just under the pass mark." />}
      {(!data || isRefused(error)) && <MarksTabs schoolId={schoolId} current="moderation" />}
      <MarksQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && <ModerationView schoolId={schoolId} data={data} busy={isFetching} />}
      </MarksQueryState>
    </div>
  );
}

function ModerationView({ schoolId, data, busy }: { schoolId: string; data: MarksModerationDto; busy: boolean }) {
  const toast = useToast();
  const [, setParams] = useSearchParams();
  const [exportReport, { isLoading: exporting }] = useExportMarksReportMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const { exam, can } = data;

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

  const doExport = async () => {
    if (!exam) return;
    setNotice(null);
    try {
      const res = await exportReport({ schoolId, body: { kind: 'moderation', examId: exam.id, classId: data.classId ?? undefined, format: 'csv', clientRequestId: newRequestId() } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, BOM + res.csv);
      toast(res.message || 'Grace record exported.');
    } catch (e) {
      setNotice(errorMessage(e));
    }
  };

  return (
    <div className={cn(page.screenPart, busy && page.busy)} aria-busy={busy || undefined}>
      <PageHeader
        title="Grace marks"
        subtitle="Give a few marks to papers just under the pass mark."
        actions={
          can.export && exam ? (
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void doExport()}>
              Export grace record
            </Button>
          ) : undefined
        }
      />
      <MarksTabs schoolId={schoolId} current="moderation" />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      {notice && <Alert tone="danger">{notice}</Alert>}

      {data.exams.length === 0 || !exam ? (
        <EmptyState title="No exam is locked yet.">Grace is given on locked marks. Lock a class on the Progress tab first.</EmptyState>
      ) : (
        <>
          <div className={styles.pickGrid}>
            <Select
              label="Exam"
              value={exam.id}
              onChange={(e) => setParam({ exam: e.target.value, class: null })}
              options={data.exams.map((x) => ({ value: x.id, label: `${x.name}, ${x.termName}, ${x.classText}` }))}
            />
            <Select
              label="Class"
              value={data.classId ?? ''}
              onChange={(e) => setParam({ class: e.target.value })}
              options={data.classes.map((c) => ({ value: c.classId, label: `${c.label}${c.locked ? '' : ' (not locked)'}${c.waiting > 0 ? `, ${c.waiting} waiting` : ''}` }))}
              disabled={data.classes.length === 0}
            />
          </div>
          <p className={styles.limitLine}>{data.limitText}</p>
          {data.state !== 'ok' && data.stateText && <Alert tone={data.state === 'published' ? 'warning' : 'info'}>{data.stateText}</Alert>}
          {data.pendingChanges > 0 && (
            <Alert tone="warning">{`${data.pendingChanges} marks ${data.pendingChanges === 1 ? 'change is' : 'changes are'} waiting for this class. Decide ${data.pendingChanges === 1 ? 'it' : 'them'} in Approvals before you publish.`}</Alert>
          )}

          {data.state === 'ok' && (
            <>
              <ul className={board.cards4} aria-label="Grace figures">
                <Count n={data.counts.listed} label="Papers listed" />
                <Count n={data.counts.given} label="Grace given" />
                <Count n={data.counts.waiting} label="Waiting" />
                <Count n={data.counts.students} label="Students" />
              </ul>
              <GraceLines key={`${exam.id}-${data.classId ?? ''}`} schoolId={schoolId} examId={exam.id} classId={data.classId} data={data} />
            </>
          )}
          <History items={data.history} />
        </>
      )}
    </div>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <li>
      <div className={board.count}>
        <span className={board.countNumber}>{n}</span>
        <span className={board.countLabel}>{label}</span>
      </div>
    </li>
  );
}

const lineTitle = (l: MarksModerationLineDto): string => `${l.studentName}, ${l.subjectName}`;

function LineBadges({ l, withGrace = true }: { l: MarksModerationLineDto; withGrace?: boolean }) {
  return (
    <>
      {withGrace && l.grace > 0 && <Badge tone="success">{MARKS_TEXTS.graceMarks(l.grace)}</Badge>}
      {l.noLongerNeeded && <Badge tone="warning">{MARKS_TEXTS.graceNoLonger}</Badge>}
      {l.changePending && <Badge tone="info">{MARKS_TEXTS.changePendingBadge}</Badge>}
    </>
  );
}

function GraceLines({ schoolId, examId, classId, data }: { schoolId: string; examId: string; classId: string | null; data: MarksModerationDto }) {
  const headId = useId();
  const [picked, setPicked] = useState<Record<string, number>>({});
  const [dialog, setDialog] = useState<'give' | 'all' | null>(null);
  const [removing, setRemoving] = useState<MarksModerationLineDto | null>(null);
  const { can, lines } = data;
  const giveable = lines.filter((l) => l.canGive);
  const pickedLines = lines.filter((l) => picked[l.key] !== undefined);
  const allPicked = giveable.length > 0 && giveable.every((l) => picked[l.key] !== undefined);

  const toggle = (l: MarksModerationLineDto, on: boolean) =>
    setPicked((p) => {
      const next = { ...p };
      if (on) next[l.key] = l.giveMax;
      else delete next[l.key];
      return next;
    });
  const toggleAll = (on: boolean) => setPicked(on ? Object.fromEntries(giveable.map((l) => [l.key, l.giveMax])) : {});
  const setAmount = (l: MarksModerationLineDto, marks: number) => setPicked((p) => ({ ...p, [l.key]: marks }));
  const done = () => {
    setDialog(null);
    setPicked({});
  };

  if (lines.length === 0) {
    return <EmptyState title={data.settings.graceLimit === 0 ? MARKS_TEXTS.graceNoneAtAll : MARKS_TEXTS.graceNone(data.settings.graceLimit)} />;
  }

  const amountSelect = (l: MarksModerationLineDto) => (
    <Select
      label={`Grace for ${lineTitle(l)}`}
      hideLabel
      className={styles.graceSelect}
      value={String(picked[l.key] ?? l.giveMax)}
      onChange={(e) => setAmount(l, Number(e.target.value))}
      options={Array.from({ length: l.giveMax }, (_, i) => ({ value: String(i + 1), label: `+${i + 1}` }))}
      disabled={picked[l.key] === undefined}
    />
  );

  const removeCell = (l: MarksModerationLineDto) =>
    l.grace > 0 ? (
      <Button size="sm" variant="secondary" disabled={!l.canRemove} title={l.canRemove ? undefined : (l.removeReason ?? undefined)} onClick={() => setRemoving(l)}>
        Remove grace
      </Button>
    ) : null;

  return (
    <>
      <div className={page.buttons}>
        <Button disabled={!can.give || pickedLines.length === 0} title={can.give ? undefined : (can.giveReason ?? undefined)} onClick={() => setDialog('give')}>
          {`Give grace to selected (${pickedLines.length})`}
        </Button>
        <Button variant="secondary" disabled={!can.giveAll || giveable.length === 0} title={can.giveAll ? undefined : (can.giveReason ?? undefined)} onClick={() => setDialog('all')}>
          Give grace to all listed
        </Button>
      </div>
      {!can.give && can.giveReason && <p className={page.small}>{can.giveReason}</p>}

      <div className={cn(styles.tableWide, page.onlyWide)}>
        <table className={styles.plainTable}>
          <caption className="sr-only">Papers within the grace limit of the pass mark</caption>
          <thead>
            <tr>
              <th scope="col">
                <Checkbox
                  label={<span className="sr-only">Select every paper that can get grace</span>}
                  checked={allPicked}
                  disabled={giveable.length === 0}
                  onChange={(e) => toggleAll(e.target.checked)}
                  id={headId}
                />
              </th>
              <th scope="col">Student</th>
              <th scope="col">Subject</th>
              <th scope="col" className={styles.numCell}>Total</th>
              <th scope="col" className={styles.numCell}>Pass mark</th>
              <th scope="col">Needs</th>
              <th scope="col">Grace</th>
              <th scope="col">New total</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.key} className={cn(l.grace > 0 && styles.rowGiven)}>
                <td>
                  <Checkbox label={<span className="sr-only">{`Select ${lineTitle(l)}`}</span>} checked={picked[l.key] !== undefined} disabled={!l.canGive} onChange={(e) => toggle(l, e.target.checked)} />
                </td>
                <th scope="row">
                  {l.roll !== null ? `${l.roll}. ` : ''}
                  {l.studentName}
                  <span className={board.markSmall}>{l.divisionLabel}</span>
                </th>
                <td>
                  {l.subjectName}
                  <div className={page.row}>
                    <LineBadges l={l} withGrace={false} />
                  </div>
                </td>
                <td className={styles.numCell}>{`${l.total} / ${l.max}`}</td>
                <td className={styles.numCell}>{l.passMark}</td>
                <td>{l.needText}</td>
                <td>{l.canGive ? amountSelect(l) : l.grace > 0 ? MARKS_TEXTS.graceMarks(l.grace) : <span className={page.small}>{l.giveReason ?? ''}</span>}</td>
                <td className={styles.numCell}>{l.newTotal !== null ? `${l.newTotal} / ${l.max}` : picked[l.key] !== undefined ? `${l.total + (picked[l.key] as number)} / ${l.max}` : ''}</td>
                <td>{removeCell(l)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={cn(styles.lineCards, page.onlyNarrow)} aria-label="Papers within the grace limit of the pass mark">
        {lines.map((l) => (
          <li key={l.key} className={cn(styles.lineCard, l.grace > 0 && styles.lineCardGiven)}>
            <div className={styles.lineHead}>
              <Checkbox label={<strong>{`${l.roll !== null ? `${l.roll}. ` : ''}${l.studentName}`}</strong>} checked={picked[l.key] !== undefined} disabled={!l.canGive} onChange={(e) => toggle(l, e.target.checked)} />
              <Badge tone="neutral">{l.needText}</Badge>
            </div>
            <div className={styles.lineFacts}>
              <span>{`${l.subjectName}, ${l.divisionLabel}`}</span>
              <span>{`Total ${l.total} / ${l.max}`}</span>
              <span>{`Pass mark ${l.passMark}`}</span>
              {l.newTotal !== null && <span>{`New total ${l.newTotal} / ${l.max}`}</span>}
            </div>
            <div className={page.row}>
              <LineBadges l={l} />
            </div>
            {!l.canGive && l.grace === 0 && l.giveReason && <p className={page.small}>{l.giveReason}</p>}
            <div className={styles.lineControls}>
              {l.canGive && amountSelect(l)}
              {removeCell(l)}
            </div>
          </li>
        ))}
      </ul>

      {dialog && classId && (
        <GiveGraceDialog
          schoolId={schoolId}
          examId={examId}
          classId={classId}
          lines={dialog === 'all' ? null : pickedLines.map((l) => ({ studentId: l.studentId, subjectId: l.subjectId, marks: picked[l.key] as number }))}
          count={dialog === 'all' ? giveable.length : pickedLines.length}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      )}
      {removing && removing.graceId && (
        <RemoveGraceDialog schoolId={schoolId} graceId={removing.graceId} label={`${lineTitle(removing)}, ${MARKS_TEXTS.graceMarks(removing.grace)}`} onClose={() => setRemoving(null)} onDone={() => setRemoving(null)} />
      )}
    </>
  );
}

function History({ items }: { items: MarksGraceHistoryDto[] }) {
  if (items.length === 0) return null;
  return (
    <section className={page.stack} aria-label="Grace record">
      <h2 className={styles.sectionTitle}>Grace record</h2>
      <ul className={styles.historyList}>
        {items.map((h) => (
          <li key={h.id} className={cn(styles.historyItem, !h.active && styles.historyRemoved)}>
            <div className={page.row}>
              <strong>{`${h.studentName}, ${h.subjectName}`}</strong>
              <Badge tone={h.active ? 'success' : 'neutral'}>{h.active ? 'Given' : 'Removed'}</Badge>
            </div>
            <span className={page.small}>{`${h.divisionLabel}. ${h.originalTotal} + ${h.grace} = ${h.newTotal}. Limit then ${h.limitAtTime}, pass mark ${h.passMarkAtTime}.`}</span>
            <span className={page.small}>{`${h.byName}, ${stamp(h.at)}${h.reason ? `. ${h.reason}` : ''}`}</span>
            {!h.active && h.removedAt !== null && <span className={page.small}>{`Removed by ${h.removedByName ?? 'staff'}, ${stamp(h.removedAt)}`}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
