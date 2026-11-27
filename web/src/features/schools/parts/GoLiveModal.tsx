import { CheckCircle2, Circle } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import { useGetGoLiveQuery, useGoLiveMutation } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, useToast } from '@/components/ui';
import styles from '../schools.module.css';

interface GoLiveModalProps {
  school: { id: string; name: string };
  onClose: () => void;
}

/** Flow 4, screen 13: Mark Live. Blocked until the UDISE code, the setup checklist and a Principal are in place. */
export function GoLiveModal({ school, onClose }: GoLiveModalProps) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetGoLiveQuery(school.id);
  const [goLive, { isLoading: saving }] = useGoLiveMutation();
  const [problem, setProblem] = useState<string | null>(null);

  const onConfirm = async () => {
    setProblem(null);
    try {
      await goLive(school.id).unwrap();
      toast(`${school.name} is now Live`);
      onClose();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={saving}
      title={`Mark ${school.name} Live`}
      description="Live schools can admit students, collect fees and mark attendance. Check that everything below is in place."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void onConfirm()} loading={saving} disabled={!data?.ready} title={data?.blockedReason}>
            Mark Live
          </Button>
        </>
      }
    >
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={3}>
        {data && (
          <>
            <ul className={styles.checkList}>
              {data.items.map((item) => (
                <li key={item.key} className={styles.checkItem}>
                  {item.ok ? (
                    <CheckCircle2 size={20} aria-hidden="true" className={`${styles.checkIcon} ${styles.checkOk}`} />
                  ) : (
                    <Circle size={20} aria-hidden="true" className={`${styles.checkIcon} ${styles.checkNo}`} />
                  )}
                  <span className={styles.docName}>
                    <span>{item.label}</span>
                    <span className={styles.docMeta}>{item.ok ? 'Done' : item.detail}</span>
                  </span>
                </li>
              ))}
            </ul>
            {!data.ready && data.blockedReason && <Alert tone="warning">{data.blockedReason}.</Alert>}
          </>
        )}
        {problem && <Alert tone="danger">{problem}</Alert>}
      </QueryState>
    </Modal>
  );
}
