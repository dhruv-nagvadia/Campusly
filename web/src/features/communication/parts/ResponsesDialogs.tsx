import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FormKind } from '@/api/dto/communicationForms';
import { useCloseFormMutation, useGetFormResponseHistoryQuery } from '@/api/endpoints/communicationForms';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Modal, useToast } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import styles from '../responses.module.css';
import { dateText, FORM_NAME } from './formText';

interface CloseProps {
  schoolId: string;
  circularId: string;
  kind: FormKind;
  onClose: () => void;
}

/** Close the poll or consent form now. Parents can no longer answer; it is never opened again. */
export function CloseFormDialog({ schoolId, circularId, kind, onClose }: CloseProps) {
  const toast = useToast();
  const [close, { isLoading }] = useCloseFormMutation();
  const [error, setError] = useState<string | null>(null);
  const name = FORM_NAME[kind];

  const submit = async () => {
    setError(null);
    try {
      const r = await close({ schoolId, circularId }).unwrap();
      toast(r.message);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Close this ${name} now?`}
      description="Parents can no longer answer or change their answer. It cannot be opened again."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Keep it open
          </Button>
          <Button variant="danger" loading={isLoading} onClick={() => void submit()}>
            Close
          </Button>
        </>
      }
    >
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}

interface HistoryProps {
  schoolId: string;
  circularId: string;
  rowKey: string;
  onClose: () => void;
}

/** Every answer ever given for one family or child, newest first. Staff cannot edit any of it. */
export function HistoryDialog({ schoolId, circularId, rowKey, onClose }: HistoryProps) {
  const { data, isLoading, error, refetch } = useGetFormResponseHistoryQuery({ schoolId, circularId, key: rowKey });
  return (
    <Modal open onClose={onClose} size="md" title={data ? `History of ${data.studentLabel}` : 'History'} description="Every answer, newest first. Nobody can change or delete an answer." footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={4}>
        {data &&
          (data.items.length === 0 ? (
            <p className={styles.body}>No answer has been given yet.</p>
          ) : (
            <ol className={styles.history} aria-label="History">
              {data.items.map((h, i) => (
                <li key={`${h.at}-${i}`} className={`${styles.historyItem} ${h.current ? styles.historyCurrent : ''}`}>
                  <span className={styles.chips}>
                    <strong>{h.answerText}</strong>
                    {h.current && <Badge tone="success">Current</Badge>}
                    {h.source === 'office' && <Badge tone="info">Recorded by office</Badge>}
                  </span>
                  <span className={styles.small}>{`${h.by.name} (${h.by.relation}), ${formatDateTime(h.at)}`}</span>
                  {h.source === 'office' && (
                    <span className={styles.small}>
                      {`Slip${h.scanName ? `: ${h.scanName}` : ''}${h.receivedOn ? `, dated ${dateText(h.receivedOn)}` : ''}${h.recordedBy ? `, recorded by ${h.recordedBy}` : ''}`}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          ))}
      </QueryState>
    </Modal>
  );
}
