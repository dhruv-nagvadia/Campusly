import { CheckCircle2, Circle } from 'lucide-react';
import type { ProgressTopicDto } from '@/api/dto/syllabusProgress';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { planDay } from './progressUi';
import styles from './progress.module.css';

interface Props {
  chapterId: string;
  chapterName: string;
  topics: ProgressTopicDto[];
  /** The caller may tick and undo here: the buttons show. */
  canTick: boolean;
  /** Disables the buttons while a save runs or the screen is on an earlier date. */
  disabled: boolean;
  busyKey: string | null;
  label: string;
  onTick: (topic: ProgressTopicDto) => void;
  onUndo: (topic: ProgressTopicDto) => void;
}

/** The topics of one chapter with their state and, for the teacher, Tick and Undo. */
export function ProgressTopicList({ chapterId, chapterName, topics, canTick, disabled, busyKey, label, onTick, onUndo }: Props) {
  return (
    <ul className={styles.topics} aria-label={label}>
      {topics.map((t) => (
        <li key={t.topicId} className={cn(styles.topic, t.ticked && styles.topicDone)}>
          <span className={styles.topicIcon}>{t.ticked ? <CheckCircle2 size={18} aria-hidden="true" /> : <Circle size={18} aria-hidden="true" />}</span>
          <div className={styles.topicText}>
            <span className={styles.topicName}>{t.name}</span>
            <span className={styles.small}>
              {t.ticked && t.completedOn ? `Done ${planDay(t.completedOn)}${t.markedBy ? ` by ${t.markedBy}` : ''}` : 'Not done'}
            </span>
            {t.ticked && (t.bySubstitute || t.markedByKind === 'office') && (
              <span className={styles.chipRow}>
                {t.bySubstitute && <Badge tone="info">{t.substituteName ? `Taught by a substitute: ${t.substituteName}` : 'Taught by a substitute'}</Badge>}
                {t.markedByKind === 'office' && <Badge tone="neutral">Marked by office</Badge>}
              </span>
            )}
          </div>
          {canTick && (
            <span className={styles.topicAction}>
              {t.ticked ? (
                <Button size="sm" variant="ghost" className={styles.touchBtn} disabled={disabled} onClick={() => onUndo(t)}>
                  Undo<span className="sr-only"> {t.name}, {chapterName}</span>
                </Button>
              ) : (
                <Button size="sm" variant="secondary" className={styles.touchBtn} disabled={disabled} loading={busyKey === `${chapterId}:${t.topicId}`} onClick={() => onTick(t)}>
                  Tick<span className="sr-only"> {t.name}, {chapterName}</span>
                </Button>
              )}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
