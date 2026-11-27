import type { ChatThreadRowDto } from '@/api/dto/chat';
import { formatDate, formatTime } from '@/lib/format';
import { dayLabel } from '../../communication/parts/chatThreadText';

/** Words of the parent's chat screens (a18) that are not fixed sentences of the server (`CHAT_TEXTS`). */

export const CHAT_SUBTITLE = "Write to your child's teachers. Phone numbers are never shared.";
export const CHAT_NO_CHILD = 'No child is linked to this mobile number. Ask the school office.';
export const CHAT_NOT_FOUND = 'We could not find that chat.';
export const CHAT_CHILD_NOT_FOUND = 'We could not find that child.';
export const CHAT_CHOOSE = 'Choose a chat.';
export const CHAT_NO_UNREAD = 'No unread messages.';
export const CHAT_EMPTY_CAN_START = 'No chats yet. Choose New message to write to a teacher.';
export const CHAT_EMPTY_CANNOT_START = 'No chats yet. When a teacher writes to you it appears here.';
export const CHAT_NO_MATCH = 'No chats match your search.';
export const CHAT_DENIED = 'You cannot see this page.';
export const CHAT_BACK = 'Back to Chat';

/** The time in a list row: "2:05 pm" today, "Yesterday", else "21 Oct 2026". */
export function rowTime(at: number | null): string {
  if (at === null) return '';
  const label = dayLabel(at);
  return label === 'Today' ? formatTime(at) : label === 'Yesterday' ? label : formatDate(at);
}

/** The preview line: "You: ..." for the family's own last message. */
export function previewOf(row: ChatThreadRowDto): string {
  if (!row.lastPreview) return 'No messages yet.';
  return row.lastMine ? `You: ${row.lastPreview}` : row.lastPreview;
}

/** "Aarav · 5-A" */
export function childLine(row: Pick<ChatThreadRowDto, 'student'>): string {
  return `${row.student.firstName} · ${row.student.divisionLabel}`;
}

/** The name a screen reader hears for a row: "Isha Menon, Class teacher, about Aarav, 2 new messages, last message 2:05 pm". */
export function rowLabel(row: ChatThreadRowDto): string {
  const parts = [row.other.name, row.other.roleLabel, `about ${row.student.firstName}`];
  if (row.unread > 0) parts.push(`${row.unread} new ${row.unread === 1 ? 'message' : 'messages'}`);
  if (row.stateText) parts.push(row.state === 'closed' ? 'Closed' : 'Read only');
  if (row.lastMessageAt !== null) parts.push(`last message ${rowTime(row.lastMessageAt)}`);
  return parts.join(', ');
}

export const stateTag = (state: ChatThreadRowDto['state']): string | null => (state === 'closed' ? 'Closed' : state === 'read_only' ? 'Read only' : null);
