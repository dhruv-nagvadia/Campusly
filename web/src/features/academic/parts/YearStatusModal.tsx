import { useState } from 'react';
import type { YearDto } from '@/api/dto/academic';
import { errorMessage } from '@/api/dto/common';
import { useChangeYearStatusMutation } from '@/api/endpoints/academic';
import { Alert, Button, Checkbox, Modal, TextField, useToast } from '@/components/ui';
import { REOPEN_REASON_MAX, REOPEN_REASON_MIN } from '@/domain/academic';
import { formatDate } from '@/lib/format';
import styles from '../academic.module.css';

export type StatusAction = 'make_current' | 'close' | 'reopen';

const COPY: Record<StatusAction, { title: (y: YearDto) => string; button: string; done: (y: YearDto) => string }> = {
  make_current: {
    title: (y) => `Make ${y.name} the Current year?`,
    button: 'Make current',
    done: (y) => `${y.name} is now the Current year`,
  },
  close: {
    title: (y) => `Close ${y.name}?`,
    button: 'Close year',
    done: (y) => `${y.name} is closed`,
  },
  reopen: {
    title: (y) => `Reopen ${y.name}?`,
    button: 'Reopen year',
    done: (y) => `${y.name} is open for changes`,
  },
};

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What closing a year locks and what stays open. Shown before Close year and Make current. */
function ClosingList({ name, summary }: { name: string; summary?: NonNullable<YearDto['current']> }) {
  return (
    <div className={styles.stack}>
      <p>
        <strong>{name}</strong>
        {summary ? ` (${formatDate(summary.start)} to ${formatDate(summary.end)}) has ${counted(summary.classCount, 'class', 'classes')}, ${counted(summary.divisionCount, 'division', 'divisions')} and ${counted(summary.holidayCount, 'holiday', 'holidays')}.` : ''}
      </p>
      <ul className={styles.changeList}>
        <li>
          <strong>Locked:</strong> the calendar (holidays and events), classes, divisions, streams, elective groups and periods per week can no longer be changed.
        </li>
        <li>
          <strong>Still open:</strong> subjects and rooms belong to the school, so they stay editable. Everything already saved is kept and can be viewed.
        </li>
        <li>
          <strong>Opening it again:</strong> only an Owner or a Full access trustee can reopen it, and must give a reason that is kept in the history.
        </li>
      </ul>
    </div>
  );
}

function Body({ action, year }: { action: StatusAction; year: YearDto }) {
  if (action === 'make_current') {
    return (
      <div className={styles.stack}>
        {year.current ? (
          <>
            <p>
              Making <strong>{year.name}</strong> current closes <strong>{year.current.name}</strong>, the year the school works in today. This is what changes:
            </p>
            <ClosingList name={year.current.name} summary={year.current} />
          </>
        ) : (
          <p>The school has no Current year, so nothing is closed.</p>
        )}
        <p>
          <strong>{year.name}</strong> ({formatDate(year.start)} to {formatDate(year.end)}) becomes the year the school works in: pages open on it and the year picker starts on it.
        </p>
        {year.classCount === 0 && (
          <Alert tone="warning">
            {year.name} has no classes yet. After this step, add them from Classes and divisions (you can copy them from {year.current?.name ?? 'another year'}).
          </Alert>
        )}
      </div>
    );
  }
  if (action === 'close') {
    return (
      <div className={styles.stack}>
        <ClosingList name={year.name} />
        <p>The school has no Current year until you make an Upcoming year current.</p>
      </div>
    );
  }
  return <p>{year.name} can be changed again until you close it. The reason is kept in the history.</p>;
}

/** Flow 6, screen 4: Make current, Close or Reopen a year. Reopening asks for a reason. */
export function YearStatusModal({ schoolId, year, action, onClose }: { schoolId: string; year: YearDto; action: StatusAction; onClose: () => void }) {
  const toast = useToast();
  const [change, { isLoading }] = useChangeYearStatusMutation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [understood, setUnderstood] = useState(false);
  const needsTick = action !== 'reopen';
  const copy = COPY[action];

  const run = async () => {
    setError(null);
    if (action === 'reopen' && reason.trim().length < REOPEN_REASON_MIN) {
      setReasonError(`Say why, in at least ${REOPEN_REASON_MIN} characters`);
      return;
    }
    setReasonError(undefined);
    try {
      await change({ schoolId, yearId: year.id, body: { action, ...(action === 'reopen' ? { reason: reason.trim() } : {}) } }).unwrap();
      toast(copy.done(year));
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
      title={copy.title(year)}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={action === 'close' ? 'danger' : 'primary'} onClick={() => void run()} loading={isLoading} disabled={needsTick && !understood} title={needsTick && !understood ? 'Tick the box to continue' : undefined}>
            {copy.button}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        <Body action={action} year={year} />
        {needsTick && (
          <Checkbox
            label={action === 'close' ? `I understand ${year.name} will be locked` : `I understand ${year.current ? `${year.current.name} will be closed and locked` : `${year.name} becomes the Current year`}`}
            checked={understood}
            onChange={(e) => setUnderstood(e.target.checked)}
          />
        )}
        {action === 'reopen' && <TextField label="Why is it being reopened?" required maxLength={REOPEN_REASON_MAX} value={reason} onChange={(e) => setReason(e.target.value)} error={reasonError} />}
      </div>
    </Modal>
  );
}
