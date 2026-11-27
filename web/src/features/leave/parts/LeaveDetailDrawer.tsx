import { FileText } from 'lucide-react';
import { useState } from 'react';
import { isApiError, errorMessage } from '@/api/dto/common';
import type { RequestHistoryDto } from '@/api/dto/approvals';
import type { LeaveDetailDto } from '@/api/dto/leave';
import { useAddLeaveDocumentsMutation, useCancelLeaveMutation, useGetLeaveQuery, useShortenLeaveMutation } from '@/api/endpoints/leave';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Drawer, FileField, KeyValueList, Modal, TextArea, TextField, useToast, type BadgeTone, type KeyValueItem } from '@/components/ui';
import { addDaysIso } from '@/domain/academic';
import { MAKER_REFUSAL } from '@/domain/approvals';
import { daysText, dateText } from '@/domain/leave';
import { formatDate, formatDateTime, formatFileSize } from '@/lib/format';
import { LEAVE_FILE_RE, LEAVE_FILES_MAX, documentsSchema } from '@/lib/validationLeave';
import { DecisionModals, type Decision } from '../../approvals/parts/DecisionModals';
import { serverFields } from '../../students/forms';
import { LeaveStatusBadge, rangeText } from '../leaveUi';
import styles from '../myLeave.module.css';

interface Props {
  schoolId: string;
  /** The leave to show; the drawer is open while this is not null. */
  id: string | null;
  onClose: () => void;
}

type Modals = 'cancel' | 'shorten' | 'recall' | 'documents';

const MAX_FILE = 5 * 1024 * 1024;
const RECALL_MIN = 10;
const RECALL_MAX = 200;
const STEP_TONE: Record<string, BadgeTone> = { Waiting: 'info', Approved: 'success', Rejected: 'danger', Skipped: 'neutral' };

/** Flow 13a, screen 3: one leave with its days, who decides, what happened, and what the person may do now. */
export function LeaveDetailDrawer({ schoolId, id, onClose }: Props) {
  if (id === null) return null;
  return <Detail key={id} schoolId={schoolId} id={id} onClose={onClose} />;
}

function Detail({ schoolId, id, onClose }: { schoolId: string; id: string; onClose: () => void }) {
  const { data, isLoading, error, refetch } = useGetLeaveQuery({ schoolId, id });
  const [modal, setModal] = useState<Modals | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const status = isApiError(error) ? error.status : 0;

  const decide = (kind: 'approve' | 'reject' | 'ask-info' | 'reply') => {
    if (!data) return;
    setDecision({
      kind,
      row: {
        id: data.request.id,
        no: data.request.no,
        action: 'leave',
        title: `${data.staffName}: ${data.typeCodes.join(' + ')} ${rangeText(data.from, data.to)} (${daysText(data.days)})`,
        amount: 0,
        makerName: data.onBehalf?.byName ?? data.staffName,
        approverRole: 'principal',
        can: data.request.can,
      },
    });
  };

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        size="lg"
        title={data ? data.no : 'Leave'}
        subtitle={
          data ? (
            <span className={styles.subline}>
              <LeaveStatusBadge status={data.status} taken={data.taken} />
              {data.stepText && <span>{data.stepText.split(':')[0]}</span>}
              {data.requestNo && <span>{data.requestNo}</span>}
            </span>
          ) : undefined
        }
        footer={data ? <Actions data={data} onModal={setModal} onDecide={decide} /> : undefined}
      >
        {status === 404 ? (
          <Alert tone="info" title="Not found">
            This leave was not found. It may belong to another school.
          </Alert>
        ) : status === 403 ? (
          <Alert tone="info" title="You cannot open this leave">
            {errorMessage(error)}
          </Alert>
        ) : (
          <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
            {data && <Body data={data} onModal={setModal} />}
          </QueryState>
        )}
      </Drawer>
      {data && modal === 'cancel' && <CancelModal schoolId={schoolId} data={data} recall={false} onClose={() => setModal(null)} />}
      {data && modal === 'recall' && <CancelModal schoolId={schoolId} data={data} recall onClose={() => setModal(null)} />}
      {data && modal === 'shorten' && <ShortenModal schoolId={schoolId} data={data} onClose={() => setModal(null)} />}
      {data && modal === 'documents' && <DocumentsModal schoolId={schoolId} data={data} onClose={() => setModal(null)} />}
      <DecisionModals decision={decision} onClose={() => setDecision(null)} />
    </>
  );
}

/* ---------- footer actions ---------- */

function Actions({ data, onModal, onDecide }: { data: LeaveDetailDto; onModal: (m: Modals) => void; onDecide: (k: 'approve' | 'reject' | 'ask-info' | 'reply') => void }) {
  const { can } = data;
  const any = can.cancel || can.shorten || can.recall || can.reply || can.decide;
  const open = data.status === 'Pending' || data.status === 'Info requested';
  if (!any) {
    // The reason why this person cannot decide, in place of the buttons.
    return open && data.request.reason ? <p className={styles.footerNote}>{data.request.reason}</p> : null;
  }
  return (
    <div className={styles.panelButtons}>
      {can.cancel && (
        <Button variant="secondary" onClick={() => onModal('cancel')}>
          Cancel leave
        </Button>
      )}
      {can.shorten && (
        <Button variant="secondary" onClick={() => onModal('shorten')}>
          Ask to shorten
        </Button>
      )}
      {can.recall && (
        <Button variant="dangerSoft" onClick={() => onModal('recall')}>
          Recall leave
        </Button>
      )}
      {can.reply && <Button onClick={() => onDecide('reply')}>Reply</Button>}
      {can.decide && (
        <>
          <Button variant="secondary" onClick={() => onDecide('ask-info')}>
            Ask for information
          </Button>
          <Button variant="dangerSoft" onClick={() => onDecide('reject')}>
            Reject
          </Button>
          <Button onClick={() => onDecide('approve')}>Approve</Button>
        </>
      )}
    </div>
  );
}

/* ---------- body ---------- */

function historyLine(h: RequestHistoryDto): string {
  const by = h.onBehalfOf ? `${h.actorName} (delegate of ${h.onBehalfOf})` : h.actorName;
  return h.kind === 'Raised' ? `Raised by ${by}` : `${h.kind} by ${by}`;
}

function Body({ data, onModal }: { data: LeaveDetailDto; onModal: (m: Modals) => void }) {
  const half = (h: string): string => (h === 'first' ? ', first half' : h === 'second' ? ', second half' : '');
  const items: KeyValueItem[] = [
    { label: 'Person', value: data.staffName },
    { label: 'Designation', value: data.designation },
    { label: 'Department', value: data.department },
    {
      label: 'Leave',
      value: (
        <ul className={styles.plain}>
          {data.parts.map((p, i) => (
            <li key={`${p.typeCode}-${i}`}>{`${p.typeName} (${p.typeCode}): ${rangeText(p.from, p.to)}, ${daysText(p.days)}${half(p.half)}`}</li>
          ))}
        </ul>
      ),
    },
    { label: 'Total', value: daysText(data.days) },
    { label: 'Reason', value: data.reason },
    ...(data.contact ? [{ label: 'Contact during leave', value: data.contact }] : []),
    ...(data.expectedDelivery ? [{ label: 'Expected delivery', value: `${dateText(data.expectedDelivery)}${data.livingChildren !== null ? `, ${data.livingChildren} children living` : ''}` }] : []),
    ...(data.periods !== null ? [{ label: 'Periods to cover', value: String(data.periods) }] : []),
    { label: 'Applied on', value: formatDate(data.createdAt) },
    ...(data.onBehalf ? [{ label: 'Applied by', value: `${data.onBehalf.byName} for ${data.staffName}` }, { label: 'Reason for applying on behalf', value: data.onBehalf.reason }] : []),
    ...(data.endedOn ? [{ label: 'Shortened', value: `The leave ended on ${dateText(data.endedOn)}` }] : []),
  ];
  const open = data.status === 'Pending' || data.status === 'Info requested';
  return (
    <div className={styles.formStack}>
      {data.status === 'Info requested' && data.question && (
        <div className={styles.question}>
          <span className={styles.questionLabel}>An approver asked</span>
          <span>{data.question}</span>
        </div>
      )}
      {data.cancel && (
        <Alert tone="info" title={data.cancel.recall ? 'Leave recalled' : 'Leave cancelled'}>
          {`${data.cancel.byName} on ${formatDate(data.cancel.at)}${data.cancel.reason ? `: ${data.cancel.reason}` : '.'}`}
        </Alert>
      )}
      {data.docDueBy && (
        <Alert tone="warning" title={`Document due by ${dateText(data.docDueBy)}`}>
          The medical certificate is still needed.
        </Alert>
      )}
      {data.appliedLate && (
        <div>
          <Badge tone="warning">Applied late</Badge>
        </div>
      )}

      <KeyValueList items={items} />

      {(data.balanceText || data.ledger.length > 0) && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Balance effect</h3>
          {data.balanceText && <p className={styles.stepNote}>{data.balanceText}</p>}
          {data.ledger.length > 0 && (
            <ul className={styles.plain}>
              {data.ledger.map((l, i) => (
                <li key={`${l.at}-${i}`}>
                  {`${l.kind}: ${l.typeCode} ${daysText(Math.abs(l.days))}`}
                  <span className={styles.small}>{` · ${l.by} · ${formatDateTime(l.at)}${l.reason ? ` · ${l.reason}` : ''}`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {data.chain.length > 0 && (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>Who decides</h3>
          <ol className={styles.chain}>
            {data.chain.map((s, i) => (
              <li key={`${s.kind}-${i}`} className={`${styles.step} ${s.current ? styles.stepCurrent : ''}`} aria-current={s.current ? 'step' : undefined}>
                <div className={styles.stepHead}>
                  <span className={styles.stepName}>{s.label}</span>
                  <span className={styles.inlineGap}>
                    {s.current && <Badge tone="accent">Current step</Badge>}
                    <Badge tone={s.state === 'Waiting' && !open ? 'neutral' : (STEP_TONE[s.state] ?? 'neutral')}>{s.state === 'Waiting' && !open ? 'Not needed' : s.state}</Badge>
                  </span>
                </div>
                {s.names.length > 0 && s.names.join(' or ') !== s.label && <span className={styles.small}>{s.names.join(' or ')}</span>}
                {s.state === 'Skipped' && s.note && <p className={styles.stepNote}>{`Skipped: ${s.note}`}</p>}
                {s.state !== 'Skipped' && s.byName && <span className={styles.small}>{`${s.byName}${s.at ? `, ${formatDateTime(s.at)}` : ''}`}</span>}
                {s.state !== 'Skipped' && s.note && <p className={styles.stepNote}>{s.note}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}

      {(data.attachments.length > 0 || data.can.addDocument) && (
        <div className={styles.section}>
          <div className={styles.sectionHead}>
            <h3 className={styles.sectionTitle}>Documents</h3>
            {data.can.addDocument && (
              <Button size="sm" variant="secondary" onClick={() => onModal('documents')}>
                Add certificate
              </Button>
            )}
          </div>
          {data.attachments.length === 0 ? (
            <p className={styles.small}>{data.docDueBy ? `Nothing added yet. Due by ${dateText(data.docDueBy)}.` : 'No documents.'}</p>
          ) : (
            <ul className={styles.files}>
              {data.attachments.map((a, i) => (
                <li key={`${a.name}-${i}`} className={styles.inlineGap}>
                  <FileText size={16} aria-hidden="true" />
                  <span>{a.name}</span>
                  <span className={styles.small}>{formatFileSize(a.size)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {open && data.request.reason === MAKER_REFUSAL && !data.can.decide && <p className={styles.small}>{MAKER_REFUSAL}</p>}

      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>History</h3>
        {data.history.length === 0 ? (
          <p className={styles.small}>Nothing yet.</p>
        ) : (
          <ol className={styles.timeline}>
            {data.history.map((h) => (
              <li key={h.id} className={styles.event}>
                <span className={styles.eventHead}>{historyLine(h)}</span>
                {h.note && <p className={styles.eventNote}>{h.note}</p>}
                <span className={styles.small}>{formatDateTime(h.at)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/* ---------- dialogs ---------- */

/** Cancel (maker) or Recall (Principal): same effect, the recall needs a reason of 10 to 200 characters. */
function CancelModal({ schoolId, data, recall, onClose }: { schoolId: string; data: LeaveDetailDto; recall: boolean; onClose: () => void }) {
  const toast = useToast();
  const [run, { isLoading }] = useCancelLeaveMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const summary = `${data.no}, ${rangeText(data.from, data.to)}, ${daysText(data.days)}.`;

  const submit = async () => {
    setFormError(null);
    const n = reason.trim().length;
    if (recall && (n < RECALL_MIN || n > RECALL_MAX)) return setError(n < RECALL_MIN ? `Write at least ${RECALL_MIN} characters.` : `Write at most ${RECALL_MAX} characters.`);
    setError(undefined);
    try {
      await run({ schoolId, id: data.id, body: { ...(reason.trim() ? { reason: reason.trim() } : {}), ...(recall ? { recall: true } : {}) } }).unwrap();
      toast(recall ? `Leave recalled. ${data.staffName} is told.` : data.status === 'Approved' ? 'Leave cancelled. The days are back in the balance.' : 'Leave cancelled.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={recall ? 'Recall leave' : 'Cancel leave'}
      description={
        recall
          ? `${summary} ${data.staffName} is called back. The approved days go back to their balance and they are told.`
          : data.status === 'Approved'
            ? `${summary} The approved days go back to your balance. No one needs to approve this.`
            : `${summary} The request is withdrawn and no one needs to decide it.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep leave
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            {recall ? 'Recall leave' : 'Cancel leave'}
          </Button>
        </>
      }
    >
      <div className={styles.formStack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea
          label={recall ? 'Reason' : 'Reason (optional)'}
          required={recall}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          error={error}
          helper={recall ? `${RECALL_MIN} to ${RECALL_MAX} characters. ${data.staffName} reads this.` : undefined}
        />
      </div>
    </Modal>
  );
}

function ShortenModal({ schoolId, data, onClose }: { schoolId: string; data: LeaveDetailDto; onClose: () => void }) {
  const toast = useToast();
  const [run, { isLoading }] = useShortenLeaveMutation();
  const [lastDay, setLastDay] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const max = addDaysIso(data.to, -1);

  const submit = async () => {
    setFormError(null);
    if (!lastDay || lastDay < data.from || lastDay > max) return setError('Pick the last day you were away.');
    setError(undefined);
    try {
      await run({ schoolId, id: data.id, body: { lastDay } }).unwrap();
      toast('Asked to shorten. Your reporting head will decide.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.lastDay) setError(fields.lastDay);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Ask to shorten"
      description={`${data.no}, ${rangeText(data.from, data.to)}. Choose the last day you were away. Your reporting head decides this request.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Ask to shorten
          </Button>
        </>
      }
    >
      <div className={styles.formStack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Last day you were away" type="date" required min={data.from} max={max} value={lastDay} onChange={(e) => setLastDay(e.target.value)} error={error} helper={`From ${dateText(data.from)} to ${dateText(max)}`} />
      </div>
    </Modal>
  );
}

function DocumentsModal({ schoolId, data, onClose }: { schoolId: string; data: LeaveDetailDto; onClose: () => void }) {
  const toast = useToast();
  const [run, { isLoading }] = useAddLeaveDocumentsMutation();
  const [files, setFiles] = useState<{ name: string; size: number }[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const add = (file: File | null) => {
    if (!file) return;
    if (!LEAVE_FILE_RE.test(file.name)) return setError('Use PDF, JPG or PNG files.');
    if (file.size > MAX_FILE) return setError('Each file can be up to 5 MB.');
    if (files.length >= LEAVE_FILES_MAX) return setError(`Attach up to ${LEAVE_FILES_MAX} files.`);
    setError(undefined);
    setFiles((l) => [...l, { name: file.name, size: file.size }]);
  };

  const submit = async () => {
    setFormError(null);
    const parsed = documentsSchema.safeParse({ attachments: files });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Add the file.');
    setError(undefined);
    try {
      await run({ schoolId, id: data.id, body: { attachments: files } }).unwrap();
      toast('Certificate added.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.attachments) setError(fields.attachments);
      else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Add certificate"
      description={`${data.no}${data.docDueBy ? `. Due by ${dateText(data.docDueBy)}` : ''}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Add certificate
          </Button>
        </>
      }
    >
      <div className={styles.formStack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {files.map((f, i) => (
          <FileField key={`${f.name}-${i}`} label={i === 0 ? 'Medical certificate' : `Medical certificate ${i + 1}`} file={{ name: f.name, size: f.size }} onFile={() => setFiles((l) => l.filter((_, n) => n !== i))} />
        ))}
        {files.length < LEAVE_FILES_MAX && (
          <FileField
            label={files.length === 0 ? 'Medical certificate' : 'Add another file'}
            hideLabel={files.length > 0}
            required={files.length === 0}
            file={null}
            onFile={add}
            accept=".pdf,.jpg,.jpeg,.png"
            error={error}
            helper={`PDF, JPG or PNG, up to ${LEAVE_FILES_MAX} files of ${formatFileSize(MAX_FILE)}`}
          />
        )}
      </div>
    </Modal>
  );
}
