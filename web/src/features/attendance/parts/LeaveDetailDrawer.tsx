import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { LeaveDto } from '@/api/dto/attendanceLeave';
import { useCancelLeaveStaffMutation, useGetLeaveQuery, useMarkLeaveDocumentMutation } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Drawer, KeyValueList, Modal, TextArea, useToast, type BadgeTone } from '@/components/ui';
import type { DocumentState, LeaveStatus } from '@/domain/attendanceLeave';
import { LEAVE_NOTE_MAX, LEAVE_NOTE_MIN } from '@/domain/attendanceLeave';
import { formatFileSize } from '@/lib/format';
import { cancelLeaveSchema } from '@/lib/validationLeaveStudent';
import { serverFields } from '../../students/forms';
import styles from '../leave.module.css';
import { DecideLeaveDialog, leaveFacts } from './DecideLeaveDialog';

const STATUS_TONE: Record<LeaveStatus, BadgeTone> = { Pending: 'warning', Approved: 'success', Rejected: 'danger', Cancelled: 'neutral' };
export const leaveTone = (s: LeaveStatus): BadgeTone => STATUS_TONE[s];

const DOCUMENT_TONE: Record<DocumentState, BadgeTone> = { none: 'neutral', pending: 'warning', received: 'success' };
export const documentTone = (d: DocumentState): BadgeTone => DOCUMENT_TONE[d];

interface Props {
  schoolId: string;
  leaveId: string;
  /** The caller may read the free text of a reason (from the list). */
  readsReason: boolean;
  onClose: () => void;
}

/** Flow 13c, screens C1 and C2: everything about one leave, with Decide, Mark certificate received and Cancel. */
export function LeaveDetailDrawer({ schoolId, leaveId, readsReason, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetLeaveQuery({ schoolId, leaveId });
  const [markDocument, { isLoading: marking }] = useMarkLeaveDocumentMutation();
  const [dialog, setDialog] = useState<'decide' | 'cancel' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const leave = data;
  const pending = leave?.status === 'Pending';
  const decideOff = pending && leave && !leave.can.decide ? (leave.decideReason ?? 'You cannot decide this leave now.') : null;

  const received = async () => {
    setActionError(null);
    try {
      await markDocument({ schoolId, leaveId }).unwrap();
      toast('Certificate marked as received.');
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <>
      {/* While a dialog is open the drawer does not answer Escape or the scrim: the dialog does. */}
      <Drawer
        open
        onClose={onClose}
        locked={dialog !== null || marking}
        title={leave ? leave.no : 'Leave'}
        subtitle={leave ? `${leave.studentName} · ${leave.divisionLabel}` : undefined}
        footer={
          leave && (
            <>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              {leave.can.cancel && (
                <Button variant="dangerSoft" onClick={() => setDialog('cancel')}>
                  Cancel leave
                </Button>
              )}
              {pending && (
                <Button disabled={!leave.can.decide} title={decideOff ?? undefined} onClick={() => setDialog('decide')}>
                  Decide
                </Button>
              )}
            </>
          )
        }
      >
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
          {leave && <Detail leave={leave} readsReason={readsReason} marking={marking} actionError={actionError} decideOff={decideOff} onReceived={() => void received()} />}
        </QueryState>
      </Drawer>
      {dialog === 'decide' && <DecideLeaveDialog schoolId={schoolId} leaveId={leaveId} readsReason={readsReason} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && leave && <CancelLeaveModal schoolId={schoolId} leave={leave} onClose={() => setDialog(null)} />}
    </>
  );
}

interface DetailProps {
  leave: LeaveDto;
  readsReason: boolean;
  marking: boolean;
  actionError: string | null;
  /** Why Decide is disabled (or null). */
  decideOff: string | null;
  onReceived: () => void;
}

function Detail({ leave, readsReason, marking, actionError, decideOff, onReceived }: DetailProps) {
  const canReason = readsReason && leave.reason !== null;
  const facts = leaveFacts(leave, readsReason);
  const effects = leave.effects && leave.status === 'Approved' ? leave.effects : null;
  const registerText = effects
    ? [
        `${effects.leaveDays} ${effects.leaveDays === 1 ? 'day' : 'days'} as Leave`,
        effects.explainedDays > 0 ? `${effects.explainedDays} Explained` : null,
        effects.conversions > 0 ? `${effects.conversions} ${effects.conversions === 1 ? 'correction' : 'corrections'} sent for locked days` : null,
      ]
        .filter(Boolean)
        .join(', ')
    : null;
  const files = readsReason && leave.attachments ? leave.attachments : [];

  return (
    <div className={styles.stack}>
      <ul className={styles.chips} aria-label="Status">
        <li>
          <Badge tone={leaveTone(leave.status)}>{leave.statusText}</Badge>
        </li>
        {leave.document !== 'none' && (
          <li>
            <Badge tone={documentTone(leave.document)}>{leave.documentLabel}</Badge>
          </li>
        )}
        {leave.explanation && (
          <li>
            <Badge tone="info">Explanation</Badge>
          </li>
        )}
        {leave.long && (
          <li>
            <Badge tone="neutral">Long leave</Badge>
          </li>
        )}
      </ul>

      {actionError && (
        <Alert tone="danger" title="That did not work">
          {actionError}
        </Alert>
      )}
      {decideOff && <Alert tone="warning">{decideOff}</Alert>}
      {leave.cancelledText && <Alert tone="info">{leave.cancelledText}</Alert>}

      <section className={styles.section} aria-label="Facts">
        <KeyValueList items={[...facts, { label: 'Requested', value: leave.createdText }, ...(registerText ? [{ label: 'Registers', value: registerText }] : [])]} />
        {!canReason && <p className={styles.small}>Your role sees the reason type only.</p>}
      </section>

      {files.length > 0 && (
        <section className={styles.section} aria-label="Attachments">
          <h3 className={styles.sectionTitle}>Attachments</h3>
          <ul className={styles.files}>
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className={styles.body}>
                {`${f.name} (${formatFileSize(f.size)})`}
              </li>
            ))}
          </ul>
        </section>
      )}

      {leave.document !== 'none' && (
        <section className={styles.section} aria-label="Certificate">
          <h3 className={styles.sectionTitle}>Certificate</h3>
          <p className={styles.body}>{leave.documentLabel}</p>
          {leave.documentHint && <p className={styles.small}>{leave.documentHint}</p>}
          {leave.document === 'pending' && leave.can.document && (
            <div>
              <Button variant="secondary" loading={marking} onClick={onReceived}>
                Mark certificate received
              </Button>
            </div>
          )}
        </section>
      )}

      <section className={styles.section} aria-label="Decisions">
        <h3 className={styles.sectionTitle}>Decisions</h3>
        {leave.decisions.length === 0 ? (
          <p className={styles.small}>{leave.status === 'Pending' ? `${leave.statusText}. No decision yet.` : 'No decision was recorded.'}</p>
        ) : (
          <ol className={styles.decisions}>
            {leave.decisions.map((d, i) => (
              <li key={`${d.stepLabel}-${i}`} className={styles.decision}>
                <div className={styles.decisionHead}>
                  <Badge tone={d.verdict === 'Approved' ? 'success' : 'danger'}>{d.verdict}</Badge>
                  <span className={styles.strong}>{d.stepLabel}</span>
                </div>
                <p className={styles.small}>{`${d.byName} · ${d.atText}`}</p>
                {d.note && <p className={styles.body}>{d.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

/* ---------- cancel with a note ---------- */

function CancelLeaveModal({ schoolId, leave, onClose }: { schoolId: string; leave: LeaveDto; onClose: () => void }) {
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelLeaveStaffMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const send = async () => {
    setFormError(null);
    const parsed = cancelLeaveSchema.safeParse({ note });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Write why the leave is cancelled');
    setError(undefined);
    try {
      await cancel({ schoolId, leaveId: leave.id, body: { note: parsed.data.note } }).unwrap();
      toast(`Leave ${leave.no} cancelled.`);
      onClose();
    } catch (err) {
      const fields = serverFields(err);
      if (fields?.note) setError(fields.note);
      else setFormError(errorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Cancel leave"
      description={`${leave.no} · ${leave.studentName}, ${leave.rangeText}. The leave will be marked Cancelled.`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep leave
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void send()}>
            Cancel leave
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea
          label="Why is the leave cancelled?"
          required
          rows={3}
          value={note}
          disabled={isLoading}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
          error={error}
          helper={`${LEAVE_NOTE_MIN} to ${LEAVE_NOTE_MAX} characters (${note.trim().length} written)`}
        />
      </div>
    </Modal>
  );
}
