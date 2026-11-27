import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { SchoolBillingDto } from '@/api/dto/billing';
import { useCancelSchoolPurchaseMutation } from '@/api/endpoints/billing';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { formatDate } from '@/lib/format';

interface CancelPurchaseModalProps {
  billing: SchoolBillingDto;
  onClose: () => void;
  onDone?: () => void;
}

/** Cancel a school's purchase for a full refund. Only before it goes Live and inside the refund window. */
export function CancelPurchaseModal({ billing, onClose, onDone }: CancelPurchaseModalProps) {
  const toast = useToast();
  const [cancel, { isLoading }] = useCancelSchoolPurchaseMutation();
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setError(null);
    try {
      await cancel(billing.schoolId).unwrap();
      toast(`Purchase for ${billing.schoolName} cancelled. Your refund is on its way.`);
      onClose();
      onDone?.();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={`Cancel the purchase for ${billing.schoolName}?`}
      description={`You get a full refund. This is possible until ${billing.cancelUntil ? formatDate(billing.cancelUntil) : 'the refund window ends'}, and only while the school is not Live.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep the school
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void confirm()}>
            Cancel and refund
          </Button>
        </>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
      <p>The school is archived. You can restore it later for free and pay again when you are ready.</p>
    </Modal>
  );
}
