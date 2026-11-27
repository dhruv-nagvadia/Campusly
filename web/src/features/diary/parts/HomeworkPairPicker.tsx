import type { HomeworkPairDto } from '@/api/dto/diary';
import { Badge, Checkbox } from '@/components/ui';
import styles from '../postHomework.module.css';
import { pairKey } from './postHelpers';

interface Props {
  pairs: HomeworkPairDto[];
  ticked: string[];
  onChange: (keys: string[]) => void;
  error?: string | undefined;
  disabled?: boolean;
}

/** One tick per division and subject the teacher holds today; several can be ticked and one item is made per division. */
export function HomeworkPairPicker({ pairs, ticked, onChange, error, disabled }: Props) {
  const toggle = (key: string, on: boolean) =>
    onChange(on ? [...ticked, key] : ticked.filter((k) => k !== key));
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>Division and subject</legend>
      <ul className={styles.pairs}>
        {pairs.map((p) => {
          const key = pairKey(p);
          return (
            <li key={key} className={styles.pair}>
              <Checkbox
                label={
                  <span className={styles.pairLabel}>
                    <span>{`${p.divisionLabel} · ${p.subjectName} · ${p.studentCount} ${p.studentCount === 1 ? 'student' : 'students'}`}</span>
                    {p.cover && <Badge tone="info">Cover today</Badge>}
                    {p.postedToday > 0 && (
                      <span className={styles.small}>{`${p.postedToday} posted today`}</span>
                    )}
                  </span>
                }
                checked={ticked.includes(key)}
                disabled={disabled}
                onChange={(e) => toggle(key, e.target.checked)}
              />
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className={styles.fieldError}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
