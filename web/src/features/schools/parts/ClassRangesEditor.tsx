import { Plus, Trash2 } from 'lucide-react';
import { Button, IconButton, Select } from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  BOARD_LABELS,
  BOARDS,
  CLASS_KEYS,
  CLASS_LABELS,
  classIndex,
  MEDIUMS,
  type Board,
  type ClassKey,
  type ClassRange,
  type Medium,
  type RangeCheck,
} from '@/domain/school';
import styles from '../schools.module.css';

interface ClassRangesEditorProps {
  value: ClassRange[];
  onChange: (next: ClassRange[]) => void;
  /** Messages per row and for the list. Shown when present. */
  check?: RangeCheck | null;
  disabled?: boolean;
}

const CLASS_OPTIONS = CLASS_KEYS.map((k) => ({ value: k, label: CLASS_LABELS[k] }));
const BOARD_OPTIONS = BOARDS.map((b) => ({ value: b, label: BOARD_LABELS[b] }));
const MEDIUM_OPTIONS = MEDIUMS.map((m) => ({ value: m, label: m }));

/** The class ranges of a school: From, To, Board and Medium per row (flow 4, screens 3 and 7). */
export function ClassRangesEditor({ value, onChange, check, disabled }: ClassRangesEditorProps) {
  const update = (i: number, patch: Partial<ClassRange>) => onChange(value.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const add = () => {
    const last = value[value.length - 1];
    const next = last ? CLASS_KEYS[Math.min(classIndex(last.to) + 1, CLASS_KEYS.length - 1)] : CLASS_KEYS[0];
    const from: ClassKey = next ?? 'nursery';
    onChange([...value, { from, to: from, board: 'CBSE', medium: 'English' }]);
  };

  return (
    <div className={styles.ranges}>
      {value.map((r, i) => {
        const message = check?.rows[i] ?? null;
        return (
          <div key={i} role="group" aria-label={`Class range ${i + 1}`} className={cn(styles.rangeRow, message && styles.rangeRowInvalid)}>
            <div className={styles.rangeFields}>
              <Select label="From" value={r.from} options={CLASS_OPTIONS} disabled={disabled} onChange={(e) => update(i, { from: e.target.value as ClassKey })} />
              <Select label="To" value={r.to} options={CLASS_OPTIONS} disabled={disabled} onChange={(e) => update(i, { to: e.target.value as ClassKey })} />
              <Select label="Board" value={r.board} options={BOARD_OPTIONS} disabled={disabled} onChange={(e) => update(i, { board: e.target.value as Board })} />
              <Select label="Medium" value={r.medium} options={MEDIUM_OPTIONS} disabled={disabled} onChange={(e) => update(i, { medium: e.target.value as Medium })} />
            </div>
            <div className={styles.rangeFoot}>
              {message ? (
                <p className={styles.rangeError} role="alert">
                  {message}
                </p>
              ) : (
                <span />
              )}
              <IconButton label={`Remove class range ${i + 1}`} icon={<Trash2 size={16} />} size="sm" disabled={disabled} onClick={() => onChange(value.filter((_, idx) => idx !== i))} />
            </div>
          </div>
        );
      })}
      {check?.general && (
        <p className={styles.rangeError} role="alert">
          {check.general}
        </p>
      )}
      <div>
        <Button variant="secondary" size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={add} disabled={disabled}>
          Add class range
        </Button>
      </div>
    </div>
  );
}
