import { AlertTriangle, Clock, Lock, MessageCircle, ScanEye, type LucideIcon } from 'lucide-react';
import type { ChatOversightFilter, ChatOversightTilesDto } from '@/api/dto/chat';
import { cn } from '@/lib/cn';
import styles from '../chatStaff.module.css';

interface Props {
  tiles: ChatOversightTilesDto;
  state: ChatOversightFilter;
  /** Choosing a tile filters the list by it; choosing the chosen tile shows all chats again. */
  onState: (state: ChatOversightFilter) => void;
}

interface Spec {
  filter: ChatOversightFilter;
  label: string;
  value: number;
  icon: LucideIcon;
  accent?: boolean;
}

/** The five figures; each is a button with the number in its name. Words and an icon carry the meaning, not the colour. */
export function ChatOversightTiles({ tiles, state, onState }: Props) {
  const specs: Spec[] = [
    { filter: 'open', label: 'Open', value: tiles.open, icon: MessageCircle },
    { filter: 'reported', label: 'Reported', value: tiles.reported, icon: AlertTriangle, accent: tiles.reported > 0 },
    { filter: 'closed', label: 'Closed', value: tiles.closed, icon: Lock },
    { filter: 'waiting', label: 'Waiting for a reply', value: tiles.waiting, icon: Clock },
    { filter: 'read_only', label: 'Read only', value: tiles.readOnly, icon: ScanEye },
  ];
  return (
    <ul className={styles.tiles} aria-label="Chats at a glance">
      {specs.map((s) => {
        const Icon = s.icon;
        return (
          <li key={s.filter} className={styles.tile}>
            <button type="button" className={styles.tileButton} aria-pressed={state === s.filter} onClick={() => onState(state === s.filter ? 'all' : s.filter)}>
              <span className={styles.tileLabel}>{s.label}</span>
              <span className={cn(styles.tileValue, s.accent && styles.accentValue)}>
                <Icon size={20} aria-hidden="true" />
                {s.value}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
