import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import { PUNCH_SOURCE_LABELS, type ReviewPunchDto } from '@/api/dto/staffAttendance';
import { useGetPunchReviewQuery, useReviewPunchMutation } from '@/api/endpoints/staffAttendance';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Drawer, EmptyState, TextField, useToast } from '@/components/ui';
import { MANUAL_REASON_MAX } from '@/domain/staffAttendance';
import styles from '../actions.module.css';

interface Props {
  schoolId: string;
  /** HR Executive: Accept and Reject are offered. Everyone else reads. */
  canDecide: boolean;
  onClose: () => void;
}

type Decision = 'accept' | 'reject';

/** Flow 13d, screen D5c: the punches that wait for HR because the phone clock differed or the punch came late. */
export function PunchReviewDrawer({ schoolId, canDecide, onClose }: Props) {
  const toast = useToast();
  const { data, isLoading, error, refetch } = useGetPunchReviewQuery({ schoolId });
  const [review] = useReviewPunchMutation();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteErrors, setNoteErrors] = useState<Record<string, string>>({});
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [working, setWorking] = useState<{ id: string; decision: Decision } | null>(null);

  const decide = async (item: ReviewPunchDto, decision: Decision) => {
    const note = (notes[item.id] ?? '').trim();
    setFailures((f) => ({ ...f, [item.id]: '' }));
    if (note.length > MANUAL_REASON_MAX) {
      setNoteErrors((e) => ({ ...e, [item.id]: `Use ${MANUAL_REASON_MAX} characters or fewer` }));
      return;
    }
    setNoteErrors((e) => ({ ...e, [item.id]: '' }));
    setWorking({ id: item.id, decision });
    try {
      const res = await review({ schoolId, punchId: item.id, body: { decision, ...(note ? { note } : {}) } }).unwrap();
      toast(res.message);
    } catch (err) {
      setFailures((f) => ({ ...f, [item.id]: errorMessage(err) }));
      // Someone else decided it: the list no longer matches the server.
      if (errorCode(err) === 'NOT_WAITING') void refetch();
    } finally {
      setWorking(null);
    }
  };

  const busy = working !== null;
  const items = data?.items ?? [];

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      locked={busy}
      title="Punches for review"
      subtitle="These punches do not count yet: the phone clock was more than 5 minutes off, or the punch came in more than 7 days late."
      footer={
        <Button variant="secondary" onClick={onClose} disabled={busy}>
          Close
        </Button>
      }
    >
      <div className={styles.form}>
        {!canDecide && data && items.length > 0 && <Alert tone="info">Only the HR Executive can accept or reject.</Alert>}
        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
          {data && error && (
            <Alert
              tone="danger"
              title="We could not refresh this"
              action={
                <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                  Try again
                </Button>
              }
            >
              {errorMessage(error)}
            </Alert>
          )}
          {data &&
            (items.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="Nothing is waiting for review." />
            ) : (
              <ul className={styles.reviewList} aria-label="Punches waiting for review">
                {items.map((p) => {
                  const mine = working?.id === p.id;
                  const summary = `${p.name}, ${p.dateText}, ${p.time}`;
                  return (
                    <li key={p.id} className={styles.reviewCard}>
                      <div className={styles.reviewHead}>
                        <span className={styles.strong}>{p.name}</span>
                        <span className={styles.body}>{`${p.dateText} at ${p.time}`}</span>
                        <span className={styles.small}>{PUNCH_SOURCE_LABELS[p.source]}</span>
                      </div>
                      {p.flags.length > 0 && (
                        <ul className={styles.chips} aria-label="Why it waits">
                          {p.flags.map((f) => (
                            <li key={f}>
                              <Badge tone="warning">{f}</Badge>
                            </li>
                          ))}
                        </ul>
                      )}
                      {p.reason && <p className={styles.small}>{`Note: ${p.reason}`}</p>}
                      {failures[p.id] && <Alert tone="danger">{failures[p.id]}</Alert>}
                      {canDecide && (
                        <>
                          <TextField
                            label="Note (optional)"
                            value={notes[p.id] ?? ''}
                            onChange={(e) => {
                              setNotes((n) => ({ ...n, [p.id]: e.target.value }));
                              setNoteErrors((er) => ({ ...er, [p.id]: '' }));
                            }}
                            error={noteErrors[p.id] || undefined}
                            disabled={busy}
                          />
                          <div className={styles.reviewActions}>
                            <Button size="sm" loading={mine && working?.decision === 'accept'} disabled={busy} onClick={() => void decide(p, 'accept')}>
                              Accept
                              <span className="sr-only">{` punch of ${summary}`}</span>
                            </Button>
                            <Button size="sm" variant="secondary" loading={mine && working?.decision === 'reject'} disabled={busy} onClick={() => void decide(p, 'reject')}>
                              Reject
                              <span className="sr-only">{` punch of ${summary}`}</span>
                            </Button>
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            ))}
        </QueryState>
      </div>
    </Drawer>
  );
}
