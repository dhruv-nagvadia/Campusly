import { useState } from 'react';
import { baseApi } from '@/api/baseApi';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { LeaveDto, LeavePreviewDto } from '@/api/dto/attendanceLeave';
import { useDecideLeaveMutation, useGetLeaveQuery, useGetLeavePreviewQuery } from '@/api/endpoints/attendanceLeave';
import { useAppDispatch } from '@/app/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, KeyValueList, Modal, TextArea, useToast, type KeyValueItem } from '@/components/ui';
import { LEAVE_NOTE_MAX, LEAVE_NOTE_MIN, LEAVE_TEXT } from '@/domain/attendanceLeave';
import { serverFields } from '../../students/forms';
import styles from '../leave.module.css';

const days = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;

/** The plain sentences of "What will change", from the numbers of the preview. */
export function previewSentences(p: LeavePreviewDto): string[] {
  const out: string[] = [];
  if (p.leaveDays > 0) out.push(`${days(p.leaveDays)} will show as Leave in the registers.`);
  if (p.changeNow > 0) out.push(`${days(p.changeNow)} marked Absent in the open register will change to Leave at once.`);
  if (p.locked > 0) out.push(`${days(p.locked)} ${p.locked === 1 ? 'is' : 'are'} already marked Absent and locked. The Principal will be asked to change ${p.locked === 1 ? 'it' : 'them'} to Leave.`);
  if (p.explained > 0) out.push(`${days(p.explained)} marked Absent will show as Explained. ${p.explained === 1 ? 'It stays' : 'They stay'} Absent.`);
  return out;
}

/** "What will change": used by the Decide dialog and by the Record leave drawer. */
export function LeavePreviewList({ preview }: { preview: LeavePreviewDto }) {
  const lines = previewSentences(preview);
  return (
    <div className={styles.previewBox}>
      <h3 className={styles.previewTitle}>What will change</h3>
      {lines.length > 0 ? (
        <ul className={styles.previewList}>
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.small}>No register changes.</p>
      )}
      {preview.principalNext && <Alert tone="info">The Principal will be asked next.</Alert>}
    </div>
  );
}

/** The facts of one leave, read only. A reason is listed only for a person who may read it (R38). */
export function leaveFacts(leave: LeaveDto, readsReason = true): KeyValueItem[] {
  const asked = leave.recorded ? `Recorded by ${leave.requestedByName}` : `${leave.requestedByName} (${leave.requestedByRelation})`;
  const channel = leave.channel === 'app' ? leave.channelLabel : `${leave.channelLabel}${leave.receivedOnText ? `, ${leave.receivedOnText}` : ''}`;
  const items: KeyValueItem[] = [
    { label: 'Student', value: `${leave.studentName} (${leave.admissionNo})` },
    { label: 'Division', value: leave.divisionLabel },
    { label: 'Dates', value: `${leave.rangeText} · ${days(leave.workingDays)}${leave.explanation ? ' · Explains an absence' : ''}` },
    { label: 'Reason type', value: leave.reasonTypeLabel },
  ];
  if (readsReason && leave.reason !== null) items.push({ label: 'Reason', value: leave.reason });
  items.push({ label: 'Asked by', value: asked }, { label: 'Received', value: channel }, { label: 'Document', value: leave.documentLabel });
  return items;
}

interface Props {
  schoolId: string;
  leaveId: string;
  readsReason?: boolean;
  onClose: () => void;
}

/** Flow 13c, screen C2: approve or reject one leave, after seeing what it changes in the registers. */
export function DecideLeaveDialog({ schoolId, leaveId, readsReason = true, onClose }: Props) {
  const toast = useToast();
  const dispatch = useAppDispatch();
  const leaveQuery = useGetLeaveQuery({ schoolId, leaveId });
  const previewQuery = useGetLeavePreviewQuery({ schoolId, leaveId });
  const [decide, { isLoading: sending }] = useDecideLeaveMutation();
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const leave = leaveQuery.data;
  const decided = !!leave && leave.status !== 'Pending';
  const blocked = !!leave && !decided && !leave.can.decide ? (leave.decideReason ?? 'You cannot decide this leave now.') : null;
  const previewReady = !!previewQuery.data;

  const send = async (decision: 'approve' | 'reject') => {
    setFormError(null);
    const text = note.trim();
    if (decision === 'reject' && text.length < LEAVE_NOTE_MIN) return setNoteError(LEAVE_TEXT.noteRequired);
    if (text.length > LEAVE_NOTE_MAX) return setNoteError(`Use ${LEAVE_NOTE_MAX} characters or fewer`);
    setNoteError(undefined);
    try {
      const res = await decide({ schoolId, leaveId, body: { decision, ...(text ? { note: text } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (err) {
      const code = errorCode(err);
      if (code === 'ALREADY_DECIDED') {
        // Someone decided first: the lists refresh and the dialog closes.
        toast(errorMessage(err), 'warning');
        dispatch(baseApi.util.invalidateTags(['Attendance']));
        onClose();
        return;
      }
      const fields = serverFields(err);
      if (fields?.note) setNoteError(fields.note);
      else setFormError(errorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Decide leave"
      description={leave ? `${leave.no} · ${leave.studentName}, ${leave.divisionLabel}` : undefined}
      locked={sending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          {leave && !decided && (
            <>
              <Button variant="danger" disabled={!!blocked || sending} title={blocked ?? undefined} onClick={() => void send('reject')}>
                Reject
              </Button>
              <Button
                loading={sending}
                disabled={!!blocked || !previewReady}
                title={blocked ?? (previewReady ? undefined : 'Wait for what will change to load.')}
                onClick={() => void send('approve')}
              >
                Approve
              </Button>
            </>
          )}
        </>
      }
    >
      <QueryState loading={leaveQuery.isLoading} error={leaveQuery.error} retry={() => void leaveQuery.refetch()} lines={5}>
        {leave && (
          <div className={styles.stack}>
            {formError && (
              <Alert tone="danger" title="The decision was not saved">
                {formError}
              </Alert>
            )}
            {decided && <Alert tone="info">{`This leave is already ${leave.status.toLowerCase()}.`}</Alert>}
            {blocked && <Alert tone="warning">{blocked}</Alert>}
            <KeyValueList items={leaveFacts(leave, readsReason)} />
            {!decided && (
              <>
                <QueryState loading={previewQuery.isLoading} error={previewQuery.error} retry={() => void previewQuery.refetch()} lines={3}>
                  {previewQuery.data && <LeavePreviewList preview={previewQuery.data} />}
                </QueryState>
                <TextArea
                  label="Reason for rejecting"
                  rows={3}
                  value={note}
                  disabled={sending || !!blocked}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setNoteError(undefined);
                  }}
                  error={noteError}
                  helper={`Needed to reject: ${LEAVE_NOTE_MIN} to ${LEAVE_NOTE_MAX} characters. The parent reads it. Optional when you approve.`}
                />
              </>
            )}
          </div>
        )}
      </QueryState>
    </Modal>
  );
}
