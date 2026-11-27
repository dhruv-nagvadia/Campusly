import { AlertTriangle, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui';
import type { CircularKind } from '@/api/dto/communication';
import styles from '../messages.module.css';

interface CircularTagsProps {
  unread?: boolean;
  emergency: boolean;
  /** The server's tag ("Withdrawn", ...). */
  tag: string | null;
  kind?: CircularKind;
}

const KIND_WORDS: Record<CircularKind, string | null> = { circular: null, poll: 'Poll', consent: 'Consent form' };

/** The tags of a circular row or page. Every state is a word as well as a colour (never colour alone). */
export function CircularTags({ unread = false, emergency, tag, kind = 'circular' }: CircularTagsProps) {
  const kindWord = KIND_WORDS[kind];
  if (!unread && !emergency && !tag && !kindWord) return null;
  return (
    <span className={styles.tags}>
      {unread && <Badge tone="accent">New</Badge>}
      {emergency && (
        <Badge tone="danger">
          <AlertTriangle size={12} aria-hidden="true" />
          Emergency
        </Badge>
      )}
      {tag && (
        <Badge tone="warning">
          {tag === 'Withdrawn' && <Undo2 size={12} aria-hidden="true" />}
          {tag}
        </Badge>
      )}
      {kindWord && <Badge tone="info">{kindWord}</Badge>}
    </span>
  );
}
