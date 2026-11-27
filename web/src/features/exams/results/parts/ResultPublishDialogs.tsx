import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ResultScheduleDto, ResultSkippedDto, ResultsClassRowDto, ResultsDivisionRowDto } from '@/api/dto/results';
import { useCancelResultScheduleMutation, usePublishResultsMutation, useRescheduleResultMutation, useSendResultsForApprovalMutation } from '@/api/endpoints/results';
import { Alert, Button, Modal, TextField, useToast } from '@/components/ui';
import { minuteOfDay } from '@/domain/communication';
import { RESULTS_TEXTS } from '@/domain/results';
import { newRequestId } from '../../examsUi';
import { addDaysIso, countOf, pct, todayIso } from '../resultsFormat';
import page from '../../marks/marks.module.css';
import styles from '../results.module.css';

/** What a send, publish or schedule left out, handed back to the board so it can list it under the table. */
export interface ResultActionDone {
  message: string;
  skipped: ResultSkippedDto[];
}

/** One unit of an action: a class (all its divisions) or one division of it. */
interface Target {
  classRow: ResultsClassRowDto;
  division: ResultsDivisionRowDto | null;
}

const unitsOf = (t: Target): ResultsDivisionRowDto[] => (t.division ? [t.division] : t.classRow.divisions);
const labelOf = (t: Target): string => (t.division ? t.division.label : t.classRow.label);
const students = (rows: readonly ResultsDivisionRowDto[]): number => rows.reduce((n, d) => n + d.students, 0);

/** The students-weighted average of the divisions that have one (the figure of the part of a class that goes). */
function averageOf(rows: readonly ResultsDivisionRowDto[]): number | null {
  const have = rows.filter((d) => d.averagePercent !== null && d.students > 0);
  const n = students(have);
  return n === 0 ? null : have.reduce((s, d) => s + (d.averagePercent as number) * d.students, 0) / n;
}

/** CHANGE_PENDING carries the divisions and the request numbers in `details`: one line each. */
function pendingLines(e: unknown): string[] {
  if (!isApiError(e)) return [];
  const list = e.data.details?.divisions;
  if (!Array.isArray(list)) return [];
  return list.map((d) => {
    const row = d as { label?: string; requestNos?: string[] };
    return `${row.label ?? ''}: ${(row.requestNos ?? []).join(', ')}`;
  });
}

function Failure({ error }: { error: unknown }) {
  const lines = pendingLines(error);
  return (
    <Alert tone="danger">
      {errorMessage(error)}
      {lines.length > 0 && (
        <ul className={styles.skipList}>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}

function Summary({ lines }: { lines: { label: string; value: string }[] }) {
  return (
    <dl className={styles.summary}>
      {lines.map((l) => (
        <div key={l.label} className={styles.summaryLine}>
          <dt>{l.label}</dt>
          <dd>{l.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function LeftOut({ rows, why }: { rows: readonly ResultsDivisionRowDto[]; why: (d: ResultsDivisionRowDto) => string | null }) {
  const left = rows.filter((d) => why(d) !== null);
  if (left.length === 0) return null;
  return (
    <div className={page.stack}>
      <p className={page.small}>Left out:</p>
      <ul className={styles.skipList} aria-label="Divisions left out">
        {left.map((d) => (
          <li key={d.divisionId}>{RESULTS_TEXTS.skippedLine(d.label, why(d) ?? '')}</li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- send for approval (the exam cell, approval on) ---------- */

interface SendProps extends Target {
  schoolId: string;
  examId: string;
  examName: string;
  onClose: () => void;
  onDone: (r: ResultActionDone) => void;
}

/** c4: send a class (or one division) to the Principal. Nothing reaches a family until the Principal approves. */
export function ResultSendDialog({ schoolId, examId, examName, classRow, division, onClose, onDone }: SendProps) {
  const toast = useToast();
  const [send, { isLoading }] = useSendResultsForApprovalMutation();
  const [failure, setFailure] = useState<unknown>(null);
  const requestId = useRef(newRequestId());
  const units = unitsOf({ classRow, division });
  const ready = units.filter((d) => d.can.send);
  const average = averageOf(ready);
  const label = labelOf({ classRow, division });

  const submit = async () => {
    setFailure(null);
    try {
      const res = await send({ schoolId, body: { examId, classId: classRow.classId, ...(division ? { divisionId: division.divisionId } : {}), clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone({ message: res.message, skipped: res.skipped });
    } catch (e) {
      setFailure(e);
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Send ${examName} results for ${label} to the Principal?`}
      description="The Principal will approve it before parents see anything."
      size="md"
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} disabled={ready.length === 0} onClick={() => void submit()}>
            Send for approval
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {failure !== null && <Failure error={failure} />}
        <Summary
          lines={[
            { label: 'Divisions included', value: String(ready.length) },
            { label: 'Students', value: String(students(ready)) },
            { label: 'Class average', value: pct(average) },
            { label: 'Below pass', value: String(ready.reduce((n, d) => n + d.belowPass, 0)) },
          ]}
        />
        <LeftOut rows={units} why={(d) => (d.can.send ? null : (d.reasons.send ?? d.blockedReason ?? 'Cannot be sent now.'))} />
        {ready.length === 0 && <p className={page.danger}>Nothing in this class can be sent now.</p>}
      </div>
    </Modal>
  );
}

/* ---------- publish now (the Principal; the exam cell when approval is off) ---------- */

interface PublishProps {
  schoolId: string;
  examId: string;
  examName: string;
  /** `all` is "Publish all N classes": every class row that can publish. */
  mode: { kind: 'target'; target: Target } | { kind: 'all'; classes: ResultsClassRowDto[] };
  /** Show "Schedule instead" (the Principal): the page opens the schedule dialog on the same target. */
  canSchedule: boolean;
  scheduleReason: string | null;
  onSchedule: () => void;
  onClose: () => void;
  onDone: (r: ResultActionDone) => void;
}

/** True between 21:00 and 07:00 in school time: WhatsApp and SMS copies wait for the morning, the app copy does not (P9). */
const quietNow = (): boolean => {
  const m = minuteOfDay(Date.now());
  return m >= 21 * 60 || m < 7 * 60;
};

/** c4: publish now. Every parent gets a message with the link (no marks in it). */
export function ResultPublishDialog({ schoolId, examId, examName, mode, canSchedule, scheduleReason, onSchedule, onClose, onDone }: PublishProps) {
  const toast = useToast();
  const [publish, { isLoading }] = usePublishResultsMutation();
  const [failure, setFailure] = useState<unknown>(null);
  const requestId = useRef(newRequestId());
  const units = mode.kind === 'all' ? mode.classes.flatMap((c) => c.divisions) : unitsOf(mode.target);
  const ready = units.filter((d) => d.can.publish);
  const title = mode.kind === 'all' ? `Publish ${examName} results for all ${mode.classes.length} classes?` : `Publish ${examName} results for ${labelOf(mode.target)}?`;

  const submit = async () => {
    setFailure(null);
    const target =
      mode.kind === 'all'
        ? { all: true }
        : { classId: mode.target.classRow.classId, ...(mode.target.division ? { divisionId: mode.target.division.divisionId } : {}) };
    try {
      const res = await publish({ schoolId, body: { examId, ...target, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone({ message: res.message, skipped: res.skipped });
    } catch (e) {
      setFailure(e);
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={title}
      description={`Every parent of ${countOf(students(ready), 'student')} gets a message with the result link. Marks are not in the message.`}
      size="md"
      locked={isLoading}
      footer={
        <div className={page.stack}>
          {!canSchedule && scheduleReason && <p className={page.small}>{scheduleReason}</p>}
          <div className={page.footerButtons}>
            <Button variant="secondary" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            {(canSchedule || scheduleReason) && (
              <Button variant="secondary" disabled={!canSchedule || isLoading} title={canSchedule ? undefined : (scheduleReason ?? undefined)} onClick={onSchedule}>
                Schedule instead
              </Button>
            )}
            <Button loading={isLoading} disabled={ready.length === 0} onClick={() => void submit()}>
              Publish now
            </Button>
          </div>
        </div>
      }
    >
      <div className={page.stack}>
        {failure !== null && <Failure error={failure} />}
        {quietNow() && <Alert tone="info">Messages after 21:00 wait until 07:00. The result is in the app at once.</Alert>}
        <Summary
          lines={[
            { label: 'Divisions', value: String(ready.length) },
            { label: 'Students', value: String(students(ready)) },
          ]}
        />
        <LeftOut rows={units} why={(d) => (d.can.publish ? null : (d.reasons.publish ?? d.blockedReason ?? 'Cannot be published now.'))} />
        {ready.length === 0 && <p className={page.danger}>No class can be published now.</p>}
      </div>
    </Modal>
  );
}

/* ---------- schedule (the Principal) ---------- */

interface ScheduleProps {
  schoolId: string;
  examId: string;
  examName: string;
  /** A class or a division of it to schedule for the first time, or a Scheduled division whose time changes. */
  mode: { kind: 'target'; target: Target } | { kind: 'all'; classes: ResultsClassRowDto[] };
  onClose: () => void;
  onDone: (r: ResultActionDone) => void;
}

/** The first school day after today is not known here; tomorrow at 16:00 is a plain suggestion the Principal changes. */
const suggestion = (): ResultScheduleDto => ({ date: addDaysIso(todayIso(), 1), time: '16:00' });

/** c4: choose a date and a time (school time). The time must be in the future; the server says so in the `at` field. */
export function ResultScheduleDialog({ schoolId, examId, examName, mode, onClose, onDone }: ScheduleProps) {
  const toast = useToast();
  const [publish, { isLoading: publishing }] = usePublishResultsMutation();
  const [reschedule, { isLoading: rescheduling }] = useRescheduleResultMutation();
  const [cancel, { isLoading: cancelling }] = useCancelResultScheduleMutation();
  const start = suggestion();
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [failure, setFailure] = useState<unknown>(null);
  const [atError, setAtError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const busy = publishing || rescheduling || cancelling;
  const division = mode.kind === 'target' ? mode.target.division : null;
  const changeRow = division !== null && division.status === 'scheduled' && division.publicationId !== null ? division : null;
  const changing = changeRow !== null;
  const units = mode.kind === 'all' ? mode.classes.flatMap((c) => c.divisions) : unitsOf(mode.target);
  const ready = units.filter((d) => d.can.schedule);
  const title = changeRow
    ? `Change the time for ${changeRow.label}`
    : mode.kind === 'all'
      ? `Schedule ${examName} results for all ${mode.classes.length} classes`
      : `Schedule ${examName} results for ${labelOf(mode.target)}`;

  const fail = (e: unknown) => {
    const at = isApiError(e) ? e.data.fields?.at : undefined;
    setAtError(at ?? null);
    setFailure(e);
  };

  const submit = async () => {
    setFailure(null);
    setAtError(null);
    const at = { date, time };
    try {
      if (changeRow?.publicationId) {
        const res = await reschedule({ schoolId, publicationId: changeRow.publicationId, body: { at, clientRequestId: requestId.current } }).unwrap();
        toast(res.message);
        onDone({ message: res.message, skipped: [] });
        return;
      }
      const target =
        mode.kind === 'all' ? { all: true } : { classId: mode.target.classRow.classId, ...(mode.target.division ? { divisionId: mode.target.division.divisionId } : {}) };
      const res = await publish({ schoolId, body: { examId, ...target, at, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone({ message: res.message, skipped: res.skipped });
    } catch (e) {
      fail(e);
    }
  };

  const cancelIt = async () => {
    if (!changeRow?.publicationId) return;
    setFailure(null);
    try {
      const res = await cancel({ schoolId, publicationId: changeRow.publicationId, clientRequestId: requestId.current }).unwrap();
      toast(res.message);
      onDone({ message: res.message, skipped: [] });
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={title}
      description="Parents see the result at this time. Marks are read when it publishes."
      size="md"
      locked={busy}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Close
          </Button>
          {changing && (
            <Button variant="dangerSoft" loading={cancelling} disabled={publishing || rescheduling} onClick={() => void cancelIt()}>
              Cancel schedule
            </Button>
          )}
          <Button loading={publishing || rescheduling} disabled={cancelling || !date || !time || (!changing && ready.length === 0)} onClick={() => void submit()}>
            {changing ? 'Change time' : 'Schedule'}
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {failure !== null && <Failure error={failure} />}
        {changeRow?.scheduledText && <p className={page.small}>{`Now: ${changeRow.scheduledText}.`}</p>}
        {changeRow?.heldText && <p className={page.danger}>{changeRow.heldText}</p>}
        <div className={styles.dateRow}>
          <TextField
            label="Date"
            type="date"
            required
            value={date}
            min={todayIso()}
            onChange={(e) => {
              setDate(e.target.value);
              setAtError(null);
            }}
            error={atError ?? undefined}
          />
          <TextField
            label="Time (school time)"
            type="time"
            required
            value={time}
            onChange={(e) => {
              setTime(e.target.value);
              setAtError(null);
            }}
          />
        </div>
        {!changing && <LeftOut rows={units} why={(d) => (d.can.schedule ? null : (d.reasons.schedule ?? d.blockedReason ?? 'Cannot be scheduled now.'))} />}
        {!changing && ready.length === 0 && <p className={page.danger}>No class can be scheduled now.</p>}
      </div>
    </Modal>
  );
}

/* ---------- cancel a schedule (a row button) ---------- */

interface CancelProps {
  schoolId: string;
  division: ResultsDivisionRowDto;
  onClose: () => void;
  onDone: (r: ResultActionDone) => void;
}

/** c4: back to Not published. Nothing was visible to families, so nothing is taken back from them. */
export function ResultCancelScheduleDialog({ schoolId, division, onClose, onDone }: CancelProps) {
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelResultScheduleMutation();
  const [failure, setFailure] = useState<unknown>(null);
  const requestId = useRef(newRequestId());

  const submit = async () => {
    if (!division.publicationId) return;
    setFailure(null);
    try {
      const res = await cancel({ schoolId, publicationId: division.publicationId, clientRequestId: requestId.current }).unwrap();
      toast(res.message);
      onDone({ message: res.message, skipped: [] });
    } catch (e) {
      setFailure(e);
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Cancel the schedule for ${division.label}?`}
      description={`${division.scheduledText ?? 'The result is scheduled'}. It goes back to Not published. Families have seen nothing.`}
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Cancel schedule
          </Button>
        </div>
      }
    >
      {failure !== null && <Failure error={failure} />}
    </Modal>
  );
}
