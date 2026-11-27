import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { LeaderDto } from '@/api/dto/school';
import { useRemoveLeaderMutation } from '@/api/endpoints/schools';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import { formatDate } from '@/lib/format';

interface RemoveLeaderModalProps {
  school: { id: string; name: string };
  leader: LeaderDto;
  /** True for a Principal handover that has not started: the plan is cancelled, nobody is removed. */
  cancelHandover?: boolean;
  onClose: () => void;
}

/** Confirms removing a leader (flow 4, screen 9) or cancelling a planned Principal handover. */
export function RemoveLeaderModal({ school, leader, cancelHandover, onClose }: RemoveLeaderModalProps) {
  const toast = useToast();
  const [remove, { isLoading }] = useRemoveLeaderMutation();
  const [problem, setProblem] = useState<string | null>(null);

  const onConfirm = async () => {
    setProblem(null);
    try {
      await remove({ id: school.id, leaderId: leader.id }).unwrap();
      toast(cancelHandover ? 'Handover cancelled' : `${leader.name} removed as ${leader.roleLabel}`);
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
      title={cancelHandover ? `Cancel the handover to ${leader.name}?` : `Remove ${leader.name} as ${leader.roleLabel}?`}
      description={
        cancelHandover
          ? `${leader.name} was to become Principal of ${school.name} on ${formatDate(leader.since)}. The current Principal stays.`
          : `They lose ${leader.roleLabel} access to ${school.name} at once. Their staff record is kept.`
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            {cancelHandover ? 'Keep handover' : 'Cancel'}
          </Button>
          <Button variant="danger" onClick={() => void onConfirm()} loading={isLoading}>
            {cancelHandover ? 'Cancel handover' : 'Remove'}
          </Button>
        </>
      }
    >
      {problem && <Alert tone="danger">{problem}</Alert>}
    </Modal>
  );
}
