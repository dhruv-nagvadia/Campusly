import { useRef, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ResultsDivisionRowDto } from '@/api/dto/results';
import { useWithdrawResultMutation } from '@/api/endpoints/results';
import { Alert, Button, Modal, TextArea, useToast } from '@/components/ui';
import { RESULT_WITHDRAW_REASON_MAX, RESULT_WITHDRAW_REASON_MIN, RESULTS_TEXTS } from '@/domain/results';
import { newRequestId } from '../../examsUi';
import page from '../../marks/marks.module.css';

interface Props {
  schoolId: string;
  division: ResultsDivisionRowDto;
  classLabel: string;
  onClose: () => void;
  /** `warning` is the 15c-3 report card line when the server sends one (always null in 15c-1). */
  onDone: (message: string, warning: string | null) => void;
}

/** c8: the Principal takes a Published result back from families with a reason (5 to 200 characters). Acknowledgements and re-checks stay on record. */
export function ResultWithdrawDialog({ schoolId, division, classLabel, onClose, onDone }: Props) {
  const toast = useToast();
  const [withdraw, { isLoading }] = useWithdrawResultMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(newRequestId());
  const trimmed = reason.trim();
  const valid = trimmed.length >= RESULT_WITHDRAW_REASON_MIN && trimmed.length <= RESULT_WITHDRAW_REASON_MAX;
  const shown = reason.length > 0 && !valid ? RESULTS_TEXTS.withdrawReasonNeeded : undefined;

  const submit = async () => {
    if (!division.publicationId) return;
    setError(null);
    try {
      const res = await withdraw({ schoolId, publicationId: division.publicationId, body: { reason: trimmed, clientRequestId: requestId.current } }).unwrap();
      toast(res.message);
      onDone(res.message, res.reportCardWarning);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={() => !isLoading && onClose()}
      title={`Withdraw results of ${division.label}?`}
      description={`Parents will see "${RESULTS_TEXTS.withdrawnFamily}" They are told. Acknowledgements and re-checks stay on record.`}
      size="md"
      locked={isLoading}
      footer={
        <div className={page.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" loading={isLoading} disabled={!valid} onClick={() => void submit()}>
            Withdraw
          </Button>
        </div>
      }
    >
      <div className={page.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <p className={page.small}>{`${classLabel}, ${division.label}. ${RESULTS_TEXTS.republishNote}`}</p>
        <TextArea
          label="Why are you withdrawing?"
          required
          rows={3}
          value={reason}
          maxLength={RESULT_WITHDRAW_REASON_MAX}
          onChange={(e) => setReason(e.target.value)}
          helper={`${RESULT_WITHDRAW_REASON_MIN} to ${RESULT_WITHDRAW_REASON_MAX} characters.`}
          error={shown}
          autoFocus
        />
        <p className={page.counter} aria-live="polite">{`${trimmed.length} of ${RESULT_WITHDRAW_REASON_MAX}`}</p>
      </div>
    </Modal>
  );
}
