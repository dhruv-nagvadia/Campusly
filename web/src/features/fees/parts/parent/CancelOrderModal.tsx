import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OrderDto } from '@/api/dto/online';
import { useCancelOrderMutation } from '@/api/endpoints/online';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { rupeeText } from '@/domain/fees';

interface CancelOrderModalProps {
  order: OrderDto;
  open: boolean;
  onClose: () => void;
}

/** Confirms ending an order that has not been paid. The order then shows as ended. */
export function CancelOrderModal({ order, open, onClose }: CancelOrderModalProps) {
  const [cancel, { isLoading }] = useCancelOrderMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const toast = useToast();

  const close = () => {
    setProblem(null);
    onClose();
  };

  const confirm = async () => {
    setProblem(null);
    try {
      await cancel(order.id).unwrap();
      toast('The order was cancelled.');
      onClose();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      locked={isLoading}
      title="Cancel this order?"
      description={`The order ${order.no} for ${rupeeText(order.amount)} will end. No money is taken. You can start again from Fees.`}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isLoading}>
            Keep the order
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void confirm()}>
            Cancel this order
          </Button>
        </>
      }
    >
      {problem && <Alert tone="danger">{problem}</Alert>}
    </Modal>
  );
}
