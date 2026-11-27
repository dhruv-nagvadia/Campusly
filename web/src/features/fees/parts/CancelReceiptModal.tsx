import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useCancelReceiptMutation, useGetReceiptQuery } from '@/api/endpoints/collection';
import { Alert, Button, Modal, Skeleton, TextArea, useToast } from '@/components/ui';
import { REASON_MAX } from '@/domain/collection';
import { formatDate, formatPaise } from '@/lib/format';
import { serverFields } from '../../students/forms';
import { AttachmentsField, type AttachedFile } from './AttachmentsField';
import styles from '../fees.module.css';

interface Props {
  schoolId: string;
  receiptId: string;
  onClose: () => void;
}

const SHORT = 'Write at least 10 characters.';
const LONG = 'Use 200 characters or fewer.';

/** Screen 7: ask for a wrong receipt to be cancelled. The Principal decides in the Approvals inbox; the maker never approves. */
export function CancelReceiptModal({ schoolId, receiptId, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading, error: loadError } = useGetReceiptQuery({ schoolId, receiptId });
  const [cancel, { isLoading: sending }] = useCancelReceiptMutation();
  const [reason, setReason] = useState('');
  const [files, setFiles] = useState<AttachedFile[]>([]);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const text = reason.trim();
    if (text.length < 10) return setError(SHORT);
    if (text.length > REASON_MAX) return setError(LONG);
    setError(undefined);
    try {
      const r = await cancel({ schoolId, receiptId, body: { reason: text, ...(files.length > 0 ? { attachments: files } : {}) } }).unwrap();
      toast(`Cancel request ${r.no} sent.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.reason) setError(fields.reason);
      else setFormError(errorMessage(e));
    }
  };

  const blocked = data && !data.can.cancel ? (data.can.cancelReason ?? 'This receipt cannot be cancelled.') : null;
  const credit = data?.creditUsed ?? 0;

  return (
    <Modal
      open
      onClose={onClose}
      locked={sending}
      title="Request cancel"
      description={data ? `${data.no} · ${data.student.name} · ${formatPaise(data.total)} · ${formatDate(data.at)}` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button loading={sending} disabled={!data || !!blocked} onClick={() => void submit()}>
            Send request
          </Button>
        </>
      }
    >
      {isLoading ? (
        <Skeleton lines={4} />
      ) : loadError || !data ? (
        <Alert tone="danger">{errorMessage(loadError)}</Alert>
      ) : (
        <div className={styles.stack}>
          {formError && <Alert tone="danger">{formError}</Alert>}
          {blocked && <Alert tone="warning">{blocked}</Alert>}
          <div className={styles.stackTight}>
            <p className={styles.small}>
              {`The receipt is marked Cancelled. ${formatPaise(data.total)} becomes due again on the lines below.${credit > 0 ? ` ${formatPaise(credit)} credit used returns to the student.` : ''}`}
            </p>
            <ul className={styles.stackTight} style={{ margin: 0, paddingLeft: 'var(--space-20)' }} aria-label="Lines of this receipt">
              {data.lines.map((l, i) => (
                <li key={`${l.head}-${i}`} className={styles.small}>{`${l.head} · ${l.period} · ${formatPaise(l.amount)}`}</li>
              ))}
            </ul>
          </div>
          <TextArea label="Reason" required value={reason} onChange={(e) => setReason(e.target.value)} error={error} helper={`10 to ${REASON_MAX} characters, for example "Wrong student chosen at the counter" · ${reason.trim().length}/${REASON_MAX}`} disabled={!!blocked} />
          <AttachmentsField files={files} onChange={setFiles} />
          <p className={styles.small}>This goes to the Principal for a decision. You cannot approve it yourself.</p>
        </div>
      )}
    </Modal>
  );
}
