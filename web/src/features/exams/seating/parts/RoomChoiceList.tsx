import { ArrowDown, ArrowUp } from 'lucide-react';
import type { SeatingRoomChoiceDto } from '@/api/dto/examSeating';
import { Checkbox, IconButton } from '@/components/ui';
import styles from '../seating.module.css';

interface Props {
  rooms: SeatingRoomChoiceDto[];
  /** The ticked rooms in the order they fill. */
  chosen: string[];
  onChange: (chosen: string[]) => void;
  disabled?: boolean;
}

/** The rooms of a plan: tick the rooms to use, and move a ticked room up or down to change the order they fill. A room used by another sitting at that time cannot be ticked. */
export function RoomChoiceList({ rooms, chosen, onChange, disabled }: Props) {
  const toggle = (id: string, on: boolean) => onChange(on ? [...chosen, id] : chosen.filter((c) => c !== id));
  const move = (id: string, by: -1 | 1) => {
    const i = chosen.indexOf(id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= chosen.length) return;
    const next = [...chosen];
    const a = next[i] as string;
    next[i] = next[j] as string;
    next[j] = a;
    onChange(next);
  };
  return (
    <ul className={styles.roomChoices} aria-label="Rooms to use">
      {rooms.map((r) => {
        const pos = chosen.indexOf(r.id);
        const on = pos >= 0;
        const helper = [[r.typeText, r.floor].filter(Boolean).join(', '), r.homeOf.length > 0 ? `Own room of ${r.homeOf.join(', ')}` : '', r.busy ?? ''].filter(Boolean).join('. ');
        return (
          <li key={r.id} className={styles.roomChoice}>
            <div className={styles.roomChoiceMain}>
              <Checkbox label={`${r.name}, ${r.capacity} seats`} checked={on} disabled={disabled || !!r.busy} onChange={(e) => toggle(r.id, e.target.checked)} helper={helper || undefined} />
            </div>
            {on && (
              <div className={styles.roomOrder}>
                <span className={styles.small}>{`Fills ${pos === 0 ? 'first' : `number ${pos + 1}`}`}</span>
                <IconButton label={`Fill ${r.name} earlier`} icon={<ArrowUp size={16} aria-hidden="true" />} variant="secondary" size="sm" disabled={disabled || pos === 0} onClick={() => move(r.id, -1)} />
                <IconButton label={`Fill ${r.name} later`} icon={<ArrowDown size={16} aria-hidden="true" />} variant="secondary" size="sm" disabled={disabled || pos === chosen.length - 1} onClick={() => move(r.id, 1)} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
