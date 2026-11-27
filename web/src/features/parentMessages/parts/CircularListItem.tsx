import { Link } from 'react-router-dom';
import type { CircularKind, ParentAnswerState } from '@/api/dto/communication';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import styles from '../messages.module.css';
import { AnswerMarker } from './AnswerMarker';
import { CircularTags } from './CircularTags';

interface CircularListItemProps {
  to: string;
  title: string;
  number: string;
  at: number;
  preview: string;
  emergency: boolean;
  tag: string | null;
  /** Parent rows only: a student's opening is never recorded, so a student row has no unread state. */
  unread?: boolean;
  kind?: CircularKind;
  senderLabel?: string;
  forLabel?: string;
  /** Poll and consent rows only (parent): what the family still has to do, and the closing date. */
  answerState?: ParentAnswerState | null;
  closesOn?: string | null;
}

/** One circular in a list (parent) or one notice in a list (student): the whole card is the link. Unread: dot, accent border, bold title and the word New. */
export function CircularListItem({ to, title, number, at, preview, emergency, tag, unread = false, kind = 'circular', senderLabel, forLabel, answerState, closesOn }: CircularListItemProps) {
  return (
    <li>
      <Link to={to} className={cn(styles.item, unread && styles.itemUnread)}>
        <span className={styles.itemHead}>
          {unread && <span className={styles.dot} aria-hidden="true" />}
          <h2 className={styles.itemTitle}>{title}</h2>
        </span>
        <CircularTags unread={unread} emergency={emergency} tag={tag} kind={kind} />
        {answerState && <AnswerMarker state={answerState} closesOn={closesOn} />}
        <p className={styles.itemMeta}>{[number, senderLabel, formatDateTime(at)].filter(Boolean).join(' · ')}</p>
        {preview && <p className={styles.itemPreview}>{preview}</p>}
        {forLabel && <p className={styles.forLabel}>{`For ${forLabel}`}</p>}
      </Link>
    </li>
  );
}
