import type { NoteStudentOptionDto } from '@/api/dto/diaryNotes';
import { Button, Checkbox } from '@/components/ui';
import styles from './note.module.css';

interface Props {
  students: NoteStudentOptionDto[];
  ticked: string[];
  max: number;
  onChange: (ids: string[]) => void;
  error?: string | undefined;
  disabled?: boolean;
}

/** The roll list with a tick per child. The teacher's own child is disabled with its reason; at the limit the other ticks are disabled with the limit line. */
export function NoteRollPicker({ students, ticked, max, onChange, error, disabled }: Props) {
  const atLimit = ticked.length >= max;
  const toggle = (id: string, on: boolean) =>
    onChange(on ? [...ticked, id] : ticked.filter((t) => t !== id));
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Students</legend>
      <div className={styles.rollTools}>
        <span
          className={styles.small}
          aria-live="polite"
        >{`${ticked.length} of ${max} selected`}</span>
        {ticked.length > 0 && (
          <Button size="sm" variant="secondary" disabled={disabled} onClick={() => onChange([])}>
            Select none
          </Button>
        )}
      </div>
      {students.length === 0 ? (
        <p className={styles.reasonLine}>Nobody is on the roll of this division.</p>
      ) : (
        <ul className={styles.roll}>
          {students.map((s) => {
            const on = ticked.includes(s.studentId);
            const blockedByLimit = atLimit && !on;
            return (
              <li key={s.studentId} className={styles.rollItem}>
                <Checkbox
                  label={`${s.roll !== null ? `${s.roll} · ` : ''}${s.name}`}
                  checked={on}
                  disabled={disabled || !s.selectable || blockedByLimit}
                  onChange={(e) => toggle(s.studentId, e.target.checked)}
                />
                {!s.selectable && s.reason && <span className={styles.small}>{s.reason}</span>}
              </li>
            );
          })}
        </ul>
      )}
      {atLimit && (
        <p className={styles.small}>{`You can choose up to ${max} students in one note.`}</p>
      )}
      {error && (
        <p role="alert" className={styles.fieldError}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
