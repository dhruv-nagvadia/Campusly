import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FeeRowDto } from '@/api/dto/enquiries';
import { useDecideFeeCancelMutation, useRequestFeeCancelMutation } from '@/api/endpoints/enquiries';
import { Alert, Button, Form, Modal, TextArea, useToast } from '@/components/ui';
import { formatINR } from '@/lib/format';
import { cancelDecisionSchema, cancelRequestSchema } from '@/lib/validationEnquiries';
import styles from '../enquiries.module.css';

interface FeeModalProps {
  schoolId: string;
  row: FeeRowDto;
  onClose: () => void;
}

const receiptLine = (row: FeeRowDto) => `${row.receiptNo}, ${formatINR(row.amount)} for ${row.childName}`;

/** Flow 10, screen 8: ask to cancel a receipt. A receipt is never deleted; a second person must approve. */
export function CancelRequestModal({ schoolId, row, onClose }: FeeModalProps) {
  const toast = useToast();
  const [request, { isLoading }] = useRequestFeeCancelMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const submit = async () => {
    setFormError(null);
    const parsed = cancelRequestSchema.safeParse({ reason });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    try {
      await request({ schoolId, applicationId: row.applicationId, body: { reason: parsed.data.reason } }).unwrap();
      toast('Cancellation requested. It needs approval.');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Request cancellation"
      description={`${receiptLine(row)}. Receipts are never deleted. A cancellation needs approval.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep the receipt
          </Button>
          <Button type="submit" form="fee-cancel-request" variant="danger" loading={isLoading}>
            Request cancellation
          </Button>
        </div>
      }
    >
      <Form
        id="fee-cancel-request"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea label="Reason" required maxLength={200} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} error={error} />
      </Form>
    </Modal>
  );
}

/** Flow 10, screen 8: a second person approves or refuses a cancellation. Never the person who asked. */
export function CancelDecisionModal({ schoolId, row, onClose }: FeeModalProps) {
  const toast = useToast();
  const [decide, { isLoading }] = useDecideFeeCancelMutation();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [choice, setChoice] = useState<boolean | null>(null);

  const submit = async (approve: boolean) => {
    setFormError(null);
    const parsed = cancelDecisionSchema.safeParse({ approve, note: note.trim() || undefined });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setError(undefined);
    setChoice(approve);
    try {
      await decide({ schoolId, applicationId: row.applicationId, body: { approve, ...(parsed.data.note ? { note: parsed.data.note } : {}) } }).unwrap();
      toast(approve ? 'Receipt cancelled.' : 'Cancellation refused. The receipt stays.');
      onClose();
    } catch (e) {
      setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title="Cancellation request"
      description={`${receiptLine(row)}.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Close
          </Button>
          <Button variant="secondary" onClick={() => void submit(false)} loading={isLoading && choice === false} disabled={isLoading}>
            Refuse
          </Button>
          <Button variant="danger" onClick={() => void submit(true)} loading={isLoading && choice === true} disabled={isLoading}>
            Approve cancellation
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {row.cancel && (
          <Alert tone="warning" title={`Asked by ${row.cancel.requestedBy}`}>
            {row.cancel.reason}
          </Alert>
        )}
        <TextArea label="Note (optional)" maxLength={200} rows={2} value={note} onChange={(e) => setNote(e.target.value)} error={error} />
      </div>
    </Modal>
  );
}
