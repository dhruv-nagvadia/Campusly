import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MemberDto } from '@/api/dto/trust';
import { useRemoveMemberMutation } from '@/api/endpoints/trust';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { useTrust } from '../useTrust';

interface RemoveMemberModalProps {
  member: MemberDto;
  onClose: () => void;
}

/** Flow 3, screen 11: Remove member. Names the person and says what happens. */
export function RemoveMemberModal({ member, onClose }: RemoveMemberModalProps) {
  const toast = useToast();
  const { trustName } = useTrust();
  const [remove, { isLoading }] = useRemoveMemberMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const pending = member.status !== 'active';

  const onConfirm = async () => {
    setProblem(null);
    try {
      await remove(member.id).unwrap();
      toast('Access removed');
      onClose();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Remove ${member.name}?`}
      description={
        pending
          ? 'The invite link will stop working.'
          : `They lose access to ${trustName} immediately. Their past actions stay in the activity log.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void onConfirm()} loading={isLoading}>
            Remove
          </Button>
        </>
      }
    >
      {problem && <Alert tone="danger">{problem}</Alert>}
    </Modal>
  );
}
