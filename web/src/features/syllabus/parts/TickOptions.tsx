import type { SubstituteDayDto } from '@/api/dto/syllabusProgress';
import { Checkbox, TextField } from '@/components/ui';
import { plural, shortDay } from './progressUi';
import type { TickChoice } from './tickCalls';
import styles from './progress.module.css';

interface Props {
  choice: TickChoice;
  onChange: (patch: Partial<TickChoice>) => void;
  range: { min: string; max: string };
  backDateDays: number;
  substituteDays: SubstituteDayDto[];
  disabled?: boolean;
  /** Message on the date field (client check or the server's `completedOn`). */
  error?: string | undefined;
}

/** The date a tick is saved for and the "Taught by a substitute" note. Shared by the C7 card and the C9 page. */
export function TickOptions({ choice, onChange, range, backDateDays, substituteDays, disabled, error }: Props) {
  const sub = substituteDays.find((d) => d.date === choice.date);
  return (
    <div className={styles.options}>
      <TextField
        type="date"
        label="Completed on"
        value={choice.date}
        min={range.min}
        max={range.max}
        disabled={disabled}
        error={error}
        helper={`Today or up to ${plural(backDateDays, 'day')} back.`}
        onChange={(e) => onChange({ date: e.target.value })}
      />
      <Checkbox
        label="Taught by a substitute"
        checked={choice.bySub}
        disabled={disabled}
        helper={sub ? `A substitute covered this class on ${shortDay(sub.date)}: ${sub.substituteName}. Tick this if that is who taught.` : undefined}
        onChange={(e) => onChange({ bySub: e.target.checked })}
      />
    </div>
  );
}
