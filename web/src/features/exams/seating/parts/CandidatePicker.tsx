import { useState } from 'react';
import type { DutyCandidateDto } from '@/api/dto/examSeating';
import { Badge, Radio, TextField } from '@/components/ui';
import { plural } from '../seatingUi';
import styles from '../duties.module.css';

/** The choice that leaves the duty without a person. */
export const LEAVE_UNFILLED = 'none';

interface Props {
  items: DutyCandidateDto[];
  /** A staff id, `LEAVE_UNFILLED`, or '' for no choice yet. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** The person on the duty now (the choice is marked "Now on this duty"). */
  currentStaffId?: string | null;
  name: string;
}

const STATE_WORD = { free: 'Free', warning: 'Check this duty', blocked: 'Cannot be chosen' } as const;
const STATE_TONE = { free: 'success', warning: 'warning', blocked: 'danger' } as const;

/** The people for one duty: free people first, their duties in the exam and that day, and every conflict in words. A person who is away is shown but cannot be chosen. */
export function CandidatePicker({ items, value, onChange, disabled, currentStaffId, name }: Props) {
  const [find, setFind] = useState('');
  const shown = items.filter((c) => !find.trim() || c.name.toLowerCase().includes(find.trim().toLowerCase()) || c.staffId === value);
  return (
    <div className={styles.stack}>
      {items.length > 10 && <TextField label="Find a person" type="search" value={find} autoComplete="off" onChange={(e) => setFind(e.target.value)} />}
      <div role="radiogroup" aria-label="People for this duty" className={styles.candidates}>
        <div className={styles.candidate}>
          <Radio name={name} label="Leave unfilled" checked={value === LEAVE_UNFILLED} disabled={disabled} onChange={() => onChange(LEAVE_UNFILLED)} helper="The duty stays in red until a person is chosen." />
        </div>
        {shown.map((c) => (
          <div key={c.staffId} className={styles.candidate}>
            <Radio
              name={name}
              label={
                <span className={styles.candidateLabel}>
                  <span className={styles.strong}>{c.name}</span>
                  <span className={styles.small}>{`${c.designation}${c.teacher ? '' : ', not a teacher'}`}</span>
                </span>
              }
              checked={value === c.staffId}
              disabled={disabled || c.state === 'blocked'}
              onChange={() => onChange(c.staffId)}
              helper={`${plural(c.dutiesInExam, 'duty', 'duties')} in this exam, ${c.dutiesThatDay} that day.${c.staffId === currentStaffId ? ' Now on this duty.' : ''}`}
            />
            <div className={styles.candidateState}>
              <Badge tone={STATE_TONE[c.state]}>{STATE_WORD[c.state]}</Badge>
              {c.conflicts.map((k) => (
                <span key={`${k.code}-${k.text}`} className={styles.small}>
                  {k.text}
                </span>
              ))}
            </div>
          </div>
        ))}
        {shown.length === 0 && <p className={styles.muted}>No person matches.</p>}
      </div>
    </div>
  );
}
