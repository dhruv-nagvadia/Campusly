import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { DateSheetSendPreviewDto } from '@/api/dto/examSheet';
import { useGetDateSheetSendPreviewQuery, useSendDateSheetMutation } from '@/api/endpoints/examSheet';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Checkbox, Modal, TextArea, useToast } from '@/components/ui';
import { SHORT_NOTICE_REASON_MAX, SHORT_NOTICE_REASON_MIN } from '@/domain/examSchedule';
import { familiesText } from '../sheetUi';
import styles from '../sheet.module.css';

interface SendDialogProps {
  schoolId: string;
  examId: string;
  classId: string;
  open: boolean;
  onClose: () => void;
}

/** a8: what the families get, the counts, the warnings and, with short notice, the reason. Nothing goes out until Send is pressed. */
export function SendDateSheetDialog({ schoolId, examId, classId, open, onClose }: SendDialogProps) {
  const { data, isLoading, error, refetch } = useGetDateSheetSendPreviewQuery({ schoolId, examId, classId }, { skip: !open });
  return (
    <Modal open={open} onClose={onClose} title={data ? `Send the date sheet of ${data.label}` : 'Send the date sheet'} size="md">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {data && <SendBody key={classId} schoolId={schoolId} examId={examId} classId={classId} data={data} onClose={onClose} />}
      </QueryState>
    </Modal>
  );
}

function SendBody({ schoolId, examId, classId, data, onClose }: { schoolId: string; examId: string; classId: string; data: DateSheetSendPreviewDto; onClose: () => void }) {
  const toast = useToast();
  const [send, sending] = useSendDateSheetMutation();
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const needsReason = data.shortNotice && !data.blocked;
  const reasonOk = !needsReason || (reason.trim().length >= SHORT_NOTICE_REASON_MIN && reason.trim().length <= SHORT_NOTICE_REASON_MAX);
  const confirmOk = data.noSyllabus === 0 || confirm;
  const disabledWhy = data.reason ?? data.blockedReason ?? (!confirmOk ? 'Tick the box to send without a syllabus.' : !reasonOk ? `Give a reason of ${SHORT_NOTICE_REASON_MIN} to ${SHORT_NOTICE_REASON_MAX} characters.` : null);

  const submit = async () => {
    setProblem(null);
    try {
      const res = await send({ schoolId, examId, classId, body: { confirmNoSyllabus: confirm, ...(needsReason ? { shortNoticeReason: reason.trim() } : {}) } }).unwrap();
      toast(res.message);
      onClose();
    } catch (e) {
      setProblem(isApiError(e) ? e.data.message : errorMessage(e));
    }
  };

  return (
    <div className={styles.dialog}>
      <p className={styles.muted}>{`${data.examName} will go to ${familiesText(data.families)}${data.studentsSee ? ` and to ${data.students} ${data.students === 1 ? 'student' : 'students'} in the app` : ''}.`}</p>
      <p className={styles.messageBox} aria-label="The message the families get">
        {data.text}
      </p>
      {data.quietUntil && <Alert tone="info">{`It is quiet hours. The app shows the date sheet at once; WhatsApp and SMS go out at ${data.quietUntil}.`}</Alert>}
      {data.reason && <Alert tone="warning">{data.reason}</Alert>}
      {data.blocked && data.blockedReason && <Alert tone="warning">{data.blockedReason}</Alert>}
      {data.warnings
        .filter((w) => w.code === 'SHORT_NOTICE')
        .map((w) => (
          <Alert key={w.code} tone="warning">
            {w.message}
          </Alert>
        ))}
      {needsReason && (
        <div>
          <TextArea label="Why is it late? (kept for staff)" value={reason} rows={2} maxLength={SHORT_NOTICE_REASON_MAX} required onChange={(e) => setReason(e.target.value)} />
          <p className={styles.counter}>{`${reason.length} of ${SHORT_NOTICE_REASON_MAX}`}</p>
        </div>
      )}
      {data.noSyllabus > 0 && <Checkbox label={`${data.noSyllabus} ${data.noSyllabus === 1 ? 'paper has' : 'papers have'} no syllabus. Send anyway.`} checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />}
      {problem && <Alert tone="danger">{problem}</Alert>}
      {disabledWhy && !problem && <p className={styles.small}>{disabledWhy}</p>}
      <div className={styles.saveButtons}>
        <Button variant="secondary" onClick={onClose} disabled={sending.isLoading}>
          Cancel
        </Button>
        <Button loading={sending.isLoading} disabled={!!disabledWhy} title={disabledWhy ?? undefined} onClick={() => void submit()}>
          {`Send to ${familiesText(data.families)}`}
        </Button>
      </div>
    </div>
  );
}
