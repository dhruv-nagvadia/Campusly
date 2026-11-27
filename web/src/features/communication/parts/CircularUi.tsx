import { Mail, MessageCircle, MessageSquare, Smartphone, type LucideIcon } from 'lucide-react';
import type { CircularChannel, CircularKind, CircularRowDto, CircularStatus } from '@/api/dto/communication';
import { Badge, ProgressBar, type BadgeTone } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import styles from '../circulars.module.css';

export const CHANNEL_LABEL: Record<CircularChannel, string> = { app: 'App', whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email' };
const CHANNEL_ICON: Record<CircularChannel, LucideIcon> = { app: Smartphone, whatsapp: MessageCircle, sms: MessageSquare, email: Mail };

export const KIND_LABEL: Record<CircularKind, string> = { circular: 'Circular', poll: 'Poll', consent: 'Consent form' };

export const STATUS_LABEL: Record<CircularStatus, string> = { awaiting: 'Awaiting approval', sent: 'Sent', returned: 'Returned', withdrawn: 'Withdrawn', cancelled: 'Cancelled' };
export const STATUS_TONE: Record<CircularStatus, BadgeTone> = { awaiting: 'warning', sent: 'success', returned: 'danger', withdrawn: 'neutral', cancelled: 'neutral' };

/** "20 Oct 2026, 2:30 pm" from epoch milliseconds. */
export const whenText = (at: number): string => formatDateTime(at);

/** "412 families" or, for a staff notice, "58 staff". */
export function audienceCountText(r: Pick<CircularRowDto, 'families' | 'staff'>): string {
  if (r.families === 0 && r.staff > 0) return `${r.staff} staff`;
  return `${r.families} ${r.families === 1 ? 'family' : 'families'}`;
}

/** The channels of a circular as icons, each with its name as text for a screen reader. */
export function ChannelIcons({ channels }: { channels: CircularChannel[] }) {
  return (
    <ul className={styles.channels} aria-label="Channels">
      {channels.map((c) => {
        const Icon = CHANNEL_ICON[c];
        return (
          <li key={c} className={styles.channel} title={CHANNEL_LABEL[c]}>
            <Icon size={16} aria-hidden="true" />
            <span className="sr-only">{CHANNEL_LABEL[c]}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Status, Emergency and Urgent as text chips (never colour alone). */
export function CircularChips({ row }: { row: Pick<CircularRowDto, 'status' | 'tag' | 'emergency' | 'urgent' | 'kind'> }) {
  return (
    <ul className={styles.chips} aria-label="Status">
      <li>
        <Badge tone={STATUS_TONE[row.status]}>{row.tag ?? STATUS_LABEL[row.status]}</Badge>
      </li>
      {row.emergency && (
        <li>
          <Badge tone="danger">Emergency</Badge>
        </li>
      )}
      {row.urgent && (
        <li>
          <Badge tone="warning">Urgent</Badge>
        </li>
      )}
      {row.kind !== 'circular' && (
        <li>
          <Badge tone="info">{KIND_LABEL[row.kind]}</Badge>
        </li>
      )}
    </ul>
  );
}

/** A read bar with the percent as text; a dash when nobody can have read it yet. */
export function ReadBar({ percent, readCount }: { percent: number | null; readCount: number }) {
  if (percent === null) return <span className={styles.small}>-</span>;
  return (
    <span className={styles.readBar}>
      <ProgressBar value={percent} max={100} label="Read" tone="success" />
      <span className={styles.readText}>
        <strong>{`${percent}%`}</strong>
        <span className={styles.small}>{`${readCount} read`}</span>
      </span>
    </span>
  );
}

/** "Page 2 of 5 · 48 circulars" with Previous and Next. */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}
