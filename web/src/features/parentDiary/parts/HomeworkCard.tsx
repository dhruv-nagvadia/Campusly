import { Camera, Clock, NotebookPen, UserX } from 'lucide-react';
import type { ParentHomeworkItemDto } from '@/api/dto/diary';
import { Badge, Button } from '@/components/ui';
import { formatDateTime, formatFileSize, formatTime } from '@/lib/format';
import styles from '../parentDiary.module.css';
import { ATTACHMENT_WORDS, dueText, fileCountText, safeLink } from './helpers';
import { FILES_NOTE } from './paths';

interface HomeworkCardProps {
  item: ParentHomeworkItemDto;
  /** Opens the submit drawer (b7). */
  onSubmit: (item: ParentHomeworkItemDto) => void;
}

/** One homework or classwork in the Diary (b6). Nothing is typed here; the only action is the submit button of online homework. */
export function HomeworkCard({ item, onSubmit }: HomeworkCardProps) {
  const due = dueText(item.dueState, item.dueDate);
  const isClasswork = item.type === 'classwork';
  const meta = [item.teacherName, formatTime(item.postedAt), item.edited && item.editedAt ? `Edited ${formatDateTime(item.editedAt)}` : null].filter(Boolean).join(' · ');
  return (
    <li>
      <article className={styles.card}>
        <div className={styles.cardTop}>
          <span className={styles.subject}>{item.subjectName}</span>
          <span className={styles.tags}>
            {isClasswork && <Badge tone="info">Classwork</Badge>}
            {item.edited && <Badge tone="neutral">Edited</Badge>}
          </span>
        </div>
        <h3 className={styles.cardTitle}>{item.title}</h3>
        <p className={styles.meta}>{meta}</p>
        {due && (
          <span className={styles.tags}>
            <Badge tone={item.dueState === 'past' ? 'neutral' : 'warning'}>
              <Clock size={12} aria-hidden="true" />
              {due}
            </Badge>
          </span>
        )}
        {item.missedInClass && (
          <p className={styles.missed}>
            <UserX size={16} aria-hidden="true" />
            Missed in class
          </p>
        )}
        {item.instructions && <p className={styles.text}>{item.instructions}</p>}
        {item.attachments.length > 0 && (
          <div className={styles.stack}>
            <ul className={styles.files} aria-label={`Attachments of ${item.title}`}>
              {item.attachments.map((a, i) => {
                const href = a.kind === 'link' ? safeLink(a.url) : null;
                return (
                  <li key={`${a.kind}-${a.name}-${i}`} className={styles.file}>
                    <span className={styles.fileKind}>{ATTACHMENT_WORDS[a.kind]}</span>
                    {href ? (
                      <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
                        {a.name || href}
                      </a>
                    ) : (
                      <span>{a.name}</span>
                    )}
                    {a.kind !== 'link' && <span className={styles.fileKind}>{formatFileSize(a.size)}</span>}
                  </li>
                );
              })}
            </ul>
            {item.attachments.some((a) => a.kind !== 'link') && <p className={styles.small}>{FILES_NOTE}</p>}
          </div>
        )}
        {!isClasswork && <WorkLine item={item} onSubmit={onSubmit} />}
      </article>
    </li>
  );
}

/** The bottom line of a homework card: notebook, nothing sent yet, Submitted, Reviewed or Redo asked. */
function WorkLine({ item, onSubmit }: HomeworkCardProps) {
  if (!item.online) {
    return (
      <div className={styles.work}>
        <span className={styles.tags}>
          <Badge tone="neutral">
            <NotebookPen size={12} aria-hidden="true" />
            In notebook
          </Badge>
        </span>
      </div>
    );
  }
  const sub = item.submission;
  const reviewed = sub?.status === 'reviewed';
  const redo = sub?.status === 'redo';
  const button = item.canSubmit ? (
    <Button variant={sub && !redo ? 'secondary' : 'primary'} iconLeft={<Camera size={16} aria-hidden="true" />} onClick={() => onSubmit(item)}>
      {sub ? 'Upload again' : 'Submit photo'}
      <span className="sr-only">{` for ${item.title}`}</span>
    </Button>
  ) : reviewed ? null : (
    <Button variant="secondary" disabled iconLeft={<Camera size={16} aria-hidden="true" />}>
      {sub ? 'Upload again' : 'Submit photo'}
    </Button>
  );
  return (
    <div className={styles.work}>
      {sub && (
        <div className={styles.workInfo}>
          <span className={styles.workLine}>
            <Badge tone={reviewed ? 'success' : redo ? 'warning' : 'info'}>{reviewed ? 'Reviewed' : redo ? 'Redo asked' : 'Submitted'}</Badge>
            {sub.late && <Badge tone="warning">Late</Badge>}
            <span className={styles.small}>{`${fileCountText(sub.fileCount)} · ${formatDateTime(sub.submittedAt)}`}</span>
          </span>
          {sub.remark && <p className={styles.remark}>{`Teacher’s remark: ${sub.remark}`}</p>}
        </div>
      )}
      {button && (
        <div className={styles.workButton}>
          {button}
          {!item.canSubmit && item.submitReason && <p className={styles.small}>{item.submitReason}</p>}
        </div>
      )}
    </div>
  );
}
