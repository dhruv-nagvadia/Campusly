import type { ChatMessageDto } from '@/api/dto/chat';
import { errorMessage, isApiError } from '@/api/dto/common';
import { formatDate, formatTime } from '@/lib/format';

/**
 * Words and small helpers of the shared chat thread parts (parent a18 and teacher a19). One place, so both sides say the same thing.
 * Fixed sentences from the server are in `CHAT_TEXTS` (`src/domain/chat.ts`); these are the page's own labels.
 */

/**
 * How often an open thread asks the server again (milliseconds). The server releases held messages on any read (R30), so the page needs no other
 * timer. Pass as `pollingInterval` with `skipPollingIfUnfocused: true` to the thread query and the list query; a send, a read and a report refresh
 * the `Chats` tag at once.
 */
export const CHAT_POLL_MS = 20_000;

export const CHAT_NOT_SENT = 'Not sent. Try again.';
export const CHAT_LOAD_OLDER = 'Load older messages';

/** "07:00": the time a held message reaches the other side, written like the server sentence "Quiet hours: your message is delivered at 07:00." */
export function hhmm(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const dayKey = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** "Today", "Yesterday" or "21 Oct 2026". */
export function dayLabel(at: number, now: number = Date.now()): string {
  if (dayKey(at) === dayKey(now)) return 'Today';
  if (dayKey(at) === dayKey(now - 24 * 60 * 60 * 1000)) return 'Yesterday';
  return formatDate(at);
}

export interface ChatDayGroup<T> {
  key: string;
  label: string;
  items: T[];
}

/** Messages (oldest first) grouped by calendar day, for the date headings. */
export function groupByDay<T>(items: T[], at: (item: T) => number, now: number = Date.now()): ChatDayGroup<T>[] {
  const groups: ChatDayGroup<T>[] = [];
  for (const item of items) {
    const key = dayKey(at(item));
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: dayLabel(at(item), now), items: [item] });
  }
  return groups;
}

export type ChatTickKind = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';

export interface ChatTickInfo {
  kind: ChatTickKind;
  /** The state in words (always shown beside the icon). */
  label: string;
  /** "Delivered at 07:00" for a message held for the quiet hours, else null. */
  detail: string | null;
}

/** The tick state of the caller's own message (CHD8). A held message is "Sent" and says when it reaches the other side. */
export function tickOf(message: ChatMessageDto, pending?: 'sending' | 'failed'): ChatTickInfo {
  if (pending === 'sending') return { kind: 'sending', label: 'Sending', detail: null };
  if (pending === 'failed') return { kind: 'failed', label: CHAT_NOT_SENT, detail: null };
  if (message.state === 'held') return { kind: 'sent', label: 'Sent', detail: message.heldUntil ? `Delivered at ${hhmm(message.heldUntil)}` : null };
  if (message.state === 'read') return { kind: 'read', label: 'Read', detail: null };
  return { kind: 'delivered', label: 'Delivered', detail: null };
}

/** The name a screen reader hears for a bubble: "Isha Menon, 9:12 am" or "Nirav Sharma, 2:05 pm, Read". */
export function bubbleName(message: ChatMessageDto, tick: ChatTickInfo | null): string {
  const parts = [message.senderName, formatTime(message.sentAt)];
  if (tick) parts.push(tick.label);
  if (message.reported) parts.push('Reported');
  return parts.join(', ');
}

/** Codes after which the thread on screen is out of date (closed, switched off, read only, limit reached): the page asks the server again. */
const STALE_CODES: readonly string[] = ['CHAT_OFF', 'THREAD_CLOSED', 'THREAD_READ_ONLY', 'DAILY_LIMIT', 'NOTICE_NOT_ACCEPTED', 'YEAR_CLOSED', 'ALREADY_REPORTED', 'NOT_REPORTABLE'];

export interface ChatFailure {
  /** The sentence for the person. */
  message: string;
  /** The server answered (final for this try); false for a lost connection (the same request id can be sent again). */
  answered: boolean;
  /** The thread on screen should be read again. */
  stale: boolean;
  /** The message to show under the text box, when the server named the field. */
  textError: string | null;
}

export function failureOf(e: unknown): ChatFailure {
  if (!isApiError(e)) return { message: errorMessage(e), answered: false, stale: false, textError: null };
  return { message: e.data.message, answered: true, stale: STALE_CODES.includes(e.data.code), textError: e.data.fields?.text ?? null };
}
