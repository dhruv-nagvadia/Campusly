import { Lock, LockOpen } from 'lucide-react';
import { useState } from 'react';
import type { PlanDto, PlanLockDto } from '@/api/dto/syllabus';
import { errorMessage } from '@/api/dto/common';
import { useSetPlanLockMutation } from '@/api/endpoints/syllabus';
import { Alert, Button, Card, Modal, Select, useToast } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { lockWords } from './planDraft';
import styles from './planDates.module.css';

const WHOLE_YEAR = '__year';

interface Pending {
  lock: boolean;
  termId: string | null;
  termName: string;
}

/** Lock and unlock of the dates of this class and subject, by term or for the whole year (Coordinator in scope, Vice Principal, Principal). */
export function PlanLockPanel({ schoolId, plan }: { schoolId: string; plan: PlanDto }) {
  const toast = useToast();
  const [setLock, { isLoading }] = useSetPlanLockMutation();
  const [termChoice, setTermChoice] = useState(WHOLE_YEAR);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A class with streams (11 and 12) has its stream on the locks; a plan answer without a lock has none to read it from.
  const stream = plan.locks[0]?.stream ?? '';
  const reach = `every division of ${plan.classLabel} for ${plan.subjectName}`;
  const yearLocked = plan.locks.some((l) => l.termId === null);
  const termId = termChoice === WHOLE_YEAR ? null : termChoice;
  const termName = termId === null ? 'Whole year' : (plan.terms.find((t) => t.id === termId)?.name ?? 'This term');
  const alreadyLocked = plan.locks.some((l) => l.termId === termId);
  const disabledReason = yearLocked && termId !== null ? 'The whole year is already locked.' : alreadyLocked ? `${termName} is already locked.` : null;

  const run = async () => {
    if (!pending) return;
    setError(null);
    try {
      const r = await setLock({ schoolId, body: { classId: plan.classId, subjectId: plan.subjectId, stream, termId: pending.termId, locked: pending.lock } }).unwrap();
      toast(r.message);
      setPending(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const open = (lock: boolean, id: string | null, name: string) => {
    setError(null);
    setPending({ lock, termId: id, termName: name });
  };

  return (
    <Card title="Lock the dates" className={styles.lockCard}>
      <div className={styles.stack}>
        <p className={styles.small}>While dates are locked, teachers send a request instead of changing a date. You can still change dates directly. A lock reaches {reach}.</p>
        {plan.locks.length > 0 ? (
          <ul className={styles.lockList} aria-label="Locks now">
            {plan.locks.map((l: PlanLockDto) => (
              <li key={l.id} className={styles.lockItem}>
                <span className={styles.lockText}>
                  <Lock size={14} aria-hidden="true" /> Locked for {lockWords(l.termName, l.termId)} by {l.lockedBy}, {formatDate(l.lockedAt)}
                </span>
                <Button size="sm" variant="secondary" iconLeft={<LockOpen size={14} aria-hidden="true" />} onClick={() => open(false, l.termId, l.termName)}>
                  Unlock
                  <span className="sr-only"> {lockWords(l.termName, l.termId)}</span>
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.small}>Nothing is locked.</p>
        )}
        <div className={styles.lockForm}>
          <Select
            label="Term"
            value={termChoice}
            onChange={(e) => setTermChoice(e.target.value)}
            options={[{ value: WHOLE_YEAR, label: 'Whole year' }, ...plan.terms.map((t) => ({ value: t.id, label: t.name }))]}
            helper={disabledReason ?? undefined}
          />
          <Button variant="secondary" iconLeft={<Lock size={16} aria-hidden="true" />} disabled={disabledReason !== null} onClick={() => open(true, termId, termName)}>
            Lock dates
          </Button>
        </div>
      </div>

      {pending && (
        <Modal
          open
          onClose={() => setPending(null)}
          locked={isLoading}
          title={pending.lock ? `Lock dates for ${lockWords(pending.termName, pending.termId)}?` : `Unlock dates for ${lockWords(pending.termName, pending.termId)}?`}
          description={
            pending.lock
              ? `Teachers of ${reach} cannot change these dates directly. They send a request to the Coordinator, and the subject teachers are told.`
              : `Teachers of ${reach} can change these dates directly again, and the subject teachers are told.`
          }
          footer={
            <>
              <Button variant="secondary" onClick={() => setPending(null)} disabled={isLoading}>
                Cancel
              </Button>
              <Button loading={isLoading} onClick={() => void run()}>
                {pending.lock ? 'Lock dates' : 'Unlock dates'}
              </Button>
            </>
          }
        >
          {error && <Alert tone="danger">{error}</Alert>}
        </Modal>
      )}
    </Card>
  );
}
