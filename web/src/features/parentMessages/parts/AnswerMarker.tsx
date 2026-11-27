import type { ParentAnswerState } from '@/api/dto/communication';
import { Badge } from '@/components/ui';
import styles from '../messages.module.css';
import { ANSWER_MARKERS, dayText } from './formHelpers';

/** Flow 14a-2: on a poll or consent row of the list, what the family still has to do, in words, and when the form closes. */
export function AnswerMarker({ state, closesOn }: { state: ParentAnswerState; closesOn?: string | null }) {
  const marker = ANSWER_MARKERS[state];
  return (
    <span className={styles.tags}>
      <Badge tone={marker.tone}>{marker.word}</Badge>
      {state !== 'closed' && closesOn && <span className={styles.small}>{`Closes on ${dayText(closesOn)}`}</span>}
    </span>
  );
}
