import { AlertTriangle } from 'lucide-react';
import type { ProgressChapterDto, ProgressTopicDto } from '@/api/dto/syllabusProgress';
import { Badge, Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { ProgressTopicList } from './ProgressTopicList';
import { CHAPTER_STATUS, EVENT_LABEL, eventTarget, planDay, plannedText, plural } from './progressUi';
import styles from './progress.module.css';

interface Props {
  chapter: ProgressChapterDto;
  /** The caller is an allotted teacher: Tick, Mark chapter done and Undo show. */
  teacher: boolean;
  /** The caller is the office: Correct shows. */
  office: boolean;
  /** Disables the tick buttons (a save is running, or the screen is on an earlier date). */
  disabled: boolean;
  disabledReason: string | undefined;
  busyKey: string | null;
  onTick: (chapter: ProgressChapterDto, topic: ProgressTopicDto | null) => void;
  onUndo: (chapter: ProgressChapterDto, topic: ProgressTopicDto | null) => void;
  onCorrect: (chapter: ProgressChapterDto) => void;
}

/** One chapter of the detail page: planned against actual, flags, topics, outcomes and the chapter's activity. */
export function ProgressChapterRow({ chapter: c, teacher, office, disabled, disabledReason, busyKey, onTick, onUndo, onCorrect }: Props) {
  const name = `${c.number}. ${c.name}`;
  const status = CHAPTER_STATUS[c.status];
  const doneTopics = c.topics.filter((t) => t.ticked).length;
  const showTick = teacher && c.can.tick;
  const showUndo = teacher && c.can.undo;
  const showCorrect = office && c.can.correct;

  return (
    <li className={cn(styles.chapter, c.excluded && styles.excluded)}>
      <div className={styles.chapterHead}>
        <div className={styles.headText}>
          <strong className={styles.title}>{name}</strong>
          <span className={styles.muted}>
            {c.unitName}
            {c.periods !== null ? `. ${plural(c.periods, 'period')}` : ''}
          </span>
        </div>
        <Badge tone={status.tone}>{c.status === 'done' && c.completedOn ? `Done ${planDay(c.completedOn)}` : status.label}</Badge>
      </div>

      <p className={styles.small}>{plannedText(c.plannedStart, c.plannedEnd)}.</p>

      <div className={styles.chipRow}>
        {c.isNow && <Badge tone="accent">Now teaching</Badge>}
        {c.overdue && (
          <Badge tone="warning">
            <AlertTriangle size={12} aria-hidden="true" /> Overdue
          </Badge>
        )}
        {c.excluded && <Badge tone="neutral">Not for this division</Badge>}
        {c.bySubstitute && <Badge tone="info">Taught by a substitute</Badge>}
        {c.completedByKind === 'office' && <Badge tone="neutral">Marked by office</Badge>}
      </div>

      {c.status === 'done' && c.completedBy && (
        <p className={styles.small}>Completed by {c.completedBy}.</p>
      )}

      {c.topics.length > 0 && (
        <details className={styles.fold}>
          <summary className={styles.summary}>
            Topics ({doneTopics} of {c.topics.length} done)
          </summary>
          <ProgressTopicList
            chapterId={c.chapterId}
            chapterName={name}
            topics={c.topics}
            canTick={showTick}
            disabled={disabled}
            busyKey={busyKey}
            label={`Topics of ${name}`}
            onTick={(t) => onTick(c, t)}
            onUndo={(t) => onUndo(c, t)}
          />
        </details>
      )}

      {c.outcomes.length > 0 && (
        <details className={styles.fold}>
          <summary className={styles.summary}>Outcomes ({c.outcomes.length})</summary>
          <ul className={styles.plainList} aria-label={`Outcomes of ${name}`}>
            {c.outcomes.map((o) => (
              <li key={o.id}>
                <strong>{o.code}</strong> {o.text}
              </li>
            ))}
          </ul>
        </details>
      )}

      {c.activity.length > 0 && (
        <details className={styles.fold}>
          <summary className={styles.summary}>Activity ({c.activity.length})</summary>
          <ul className={styles.plainList} aria-label={`Activity of ${name}`}>
            {c.activity.map((e) => (
              <li key={e.id}>
                {EVENT_LABEL[e.kind]}: {eventTarget(e)}, {planDay(e.completedOn)}. {e.by}, {formatDateTime(e.at)}.{e.reason ? ` Reason: ${e.reason}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}

      {(showTick || showUndo || showCorrect) && (
        <div className={styles.rowActions}>
          {showTick && (
            <Button size="sm" className={styles.touchBtn} disabled={disabled} loading={busyKey === `${c.chapterId}:`} title={disabledReason} onClick={() => onTick(c, null)}>
              Mark chapter done<span className="sr-only">: {name}</span>
            </Button>
          )}
          {showUndo && c.topics.length === 0 && (
            <Button size="sm" variant="secondary" className={styles.touchBtn} disabled={disabled} title={disabledReason} onClick={() => onUndo(c, null)}>
              Undo<span className="sr-only"> {name}</span>
            </Button>
          )}
          {showUndo && c.topics.length > 0 && (
            <Button size="sm" variant="secondary" className={styles.touchBtn} disabled={disabled} title={disabledReason} onClick={() => onUndo(c, null)}>
              Undo every tick<span className="sr-only"> of {name}</span>
            </Button>
          )}
          {showCorrect && (
            <Button size="sm" variant="secondary" className={styles.touchBtn} onClick={() => onCorrect(c)}>
              Correct<span className="sr-only"> {name}</span>
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
