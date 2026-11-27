import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useArchiveSchoolMutation, useGetArchiveCheckQuery, useRestoreSchoolMutation } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Modal, useToast } from '@/components/ui';
import { SCHOOL_STATUS_LABELS } from '@/domain/school';

interface ArchiveModalProps {
  school: { id: string; name: string; archivedFrom?: 'setting_up' | 'live'; billing: { restoreNeedsPayment: boolean } };
  mode: 'archive' | 'restore';
  onClose: () => void;
}

/** Flow 4, screen 14: Archive a closed school, or restore it. Owner only. */
export function ArchiveModal({ school, mode, onClose }: ArchiveModalProps) {
  const toast = useToast();
  const navigate = useNavigate();
  const check = useGetArchiveCheckQuery(school.id, { skip: mode === 'restore' });
  const [archive, { isLoading: archiving }] = useArchiveSchoolMutation();
  const [restore, { isLoading: restoring }] = useRestoreSchoolMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const busy = archiving || restoring;

  const onConfirm = async () => {
    setProblem(null);
    try {
      if (mode === 'archive') {
        await archive(school.id).unwrap();
        toast(`${school.name} archived`);
        navigate('/schools');
      } else {
        await restore(school.id).unwrap();
        toast(`${school.name} restored`);
      }
      onClose();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  if (mode === 'restore' && school.billing.restoreNeedsPayment) {
    return (
      <Modal
        open
        onClose={onClose}
        title={`Pay to restore ${school.name}`}
        description="The paid year of this school has ended. Restoring starts a new paid year from today. All data was kept."
        footer={
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <ButtonLink to={`/trust/billing/pay/${school.id}`}>Continue to payment</ButtonLink>
          </>
        }
      />
    );
  }

  if (mode === 'restore') {
    return (
      <Modal
        open
        onClose={onClose}
        locked={busy}
        title={`Restore ${school.name}?`}
        description={`It goes back to ${SCHOOL_STATUS_LABELS[school.archivedFrom ?? 'setting_up']} and can be used every day again. All data was kept.`}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void onConfirm()} loading={busy}>
              Restore school
            </Button>
          </>
        }
      >
        {problem && <Alert tone="danger">{problem}</Alert>}
      </Modal>
    );
  }

  const blocked = !!check.data?.message;
  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      title={`Archive ${school.name}?`}
      description="The school becomes read-only and disappears from daily use. All data is kept and an Owner can restore it."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => void onConfirm()} loading={archiving} disabled={!check.data || blocked}>
            Archive school
          </Button>
        </>
      }
    >
      <QueryState loading={check.isLoading} error={check.error} retry={() => void check.refetch()} lines={2}>
        {check.data?.message && <Alert tone="danger">{check.data.message}</Alert>}
        {problem && <Alert tone="danger">{problem}</Alert>}
      </QueryState>
    </Modal>
  );
}
