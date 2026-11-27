import { Link } from 'react-router-dom';
import type { CalendarLinkedCircularDto } from '@/api/dto/calendar';
import { useGetCalendarLinkChoicesQuery } from '@/api/endpoints/calendar';
import { Button, Select } from '@/components/ui';
import styles from '../calendarDrawer.module.css';

interface Props {
  schoolId: string;
  yearId: string;
  /** The entry being changed, so its own current link is still offered. */
  entryId: string | null;
  value: string | null;
  /** The linked circular as the server named it when the entry was read. */
  current: CalendarLinkedCircularDto | null;
  error?: string | undefined;
  disabled: boolean;
  onChange: (circularId: string | null) => void;
}

/** Link a circular, poll or consent form of the year that has no entry yet; Remove link takes it off. */
export function CalendarLinkPicker({ schoolId, yearId, entryId, value, current, error, disabled, onChange }: Props) {
  const { data, isLoading, error: loadError } = useGetCalendarLinkChoicesQuery({ schoolId, kind: 'circular', yearId, ...(entryId ? { entryId } : {}) });
  const options = [{ value: '', label: isLoading ? 'Loading…' : 'No circular linked' }, ...(data?.items ?? []).map((c) => ({ value: c.id, label: `${c.label} (${c.hint})` }))];
  // The linked circular is always offered, even before the choices arrive.
  if (value && !options.some((o) => o.value === value)) options.push({ value, label: current ? `${current.number} ${current.title}` : 'Linked circular' });

  return (
    <div className={styles.group}>
      <Select
        label="Link a circular"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value === '' ? null : e.target.value)}
        options={options}
        disabled={disabled}
        error={error}
        helper={loadError ? 'The circulars could not be loaded. Try again later.' : 'Parents can open the circular from the calendar. Link a poll or consent form to collect answers.'}
      />
      {value && current && current.id === value && (
        <Link className={styles.link} to={`/schools/${schoolId}/circulars/${current.id}`}>
          {`${current.number} ${current.title}${current.tag ? ` (${current.tag})` : ''}`}
        </Link>
      )}
      {value && !disabled && (
        <div>
          <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
            Remove link
          </Button>
        </div>
      )}
    </div>
  );
}
