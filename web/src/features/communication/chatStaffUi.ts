/**
 * Flow 14a-4, staff side (a19 teacher, a20 oversight): small pure helpers for the pages. Paths are in `chatUi.ts`; limits and fixed sentences in
 * `src/domain/chat.ts`. The parent side and the shared thread parts (U1) do not use this file.
 */
import type { BadgeTone } from '@/components/ui';
import type { ChatReviewDto, ChatThreadState } from '@/api/dto/chat';
import { errorMessage, isApiError } from '@/api/dto/common';
import { formatDate, formatTime } from '@/lib/format';

/** "24 Oct, 5:12 pm" */
export const stamp = (at: number): string => `${formatDate(at).replace(/ \d{4}$/, '')}, ${formatTime(at)}`;

export const STATE_TONE: Record<ChatThreadState, BadgeTone> = { open: 'success', closed: 'danger', read_only: 'neutral' };

/** "Waiting 3 school days" */
export const waitingText = (days: number): string => `Waiting ${days} school ${days === 1 ? 'day' : 'days'}`;

/** One short problem line for a reason box, or null when the text is fine. `min` 0 means the text is optional. */
export function reasonProblem(text: string, min: number, max: number): string | null {
  const n = text.trim().length;
  if (n < min) return `Write at least ${min} characters.`;
  if (n > max) return `Use at most ${max} characters.`;
  return null;
}

export const NO_REOPEN_REASON = 'Only the Principal and Vice Principal can reopen a chat.';

/* ---------- the opened review is kept in page state and patched after each write; a re-read would write a new access entry ---------- */

/** After Close chat: the thread is closed, the Close button is off and Reopen follows the list rights. */
export function reviewClosed(r: ChatReviewDto, by: string, at: number, reason: string, canReopen: boolean): ChatReviewDto {
  return {
    ...r,
    thread: { ...r.thread, state: 'closed' },
    closed: { by, at, reason },
    can: { ...r.can, close: false, reopen: canReopen },
    reasons: { ...r.reasons, close: 'This chat is already closed.', reopen: canReopen ? null : NO_REOPEN_REASON },
  };
}

/** After Reopen chat. */
export function reviewReopened(r: ChatReviewDto, canClose: boolean): ChatReviewDto {
  return {
    ...r,
    thread: { ...r.thread, state: 'open' },
    closed: null,
    can: { ...r.can, reopen: false, close: canClose },
    reasons: { ...r.reasons, reopen: 'This chat is not closed.', close: null },
  };
}

/** After Resolve on one message: its report is resolved; the thread's open report count is the server's answer. */
export function reviewResolved(r: ChatReviewDto, messageId: string, by: string, at: number, note: string, openReports: number): ChatReviewDto {
  const messages = r.messages.map((m) =>
    m.id === messageId && m.report ? { ...m, report: { ...m.report, resolved: true, resolvedBy: by, resolvedAt: at, resolvedNote: note === '' ? null : note } } : m,
  );
  return { ...r, messages, thread: { ...r.thread, openReports } };
}

/** The heading over a day of messages: "Today", "Yesterday" or "24 Oct 2026". */
export function dayHeading(at: number, now: number = Date.now()): string {
  const day = (t: number) => new Date(t).toDateString();
  if (day(at) === day(now)) return 'Today';
  if (day(at) === day(now - 86_400_000)) return 'Yesterday';
  return formatDate(at);
}

/** What a refused call says to a dialog: the server's sentence, and whether it belongs to the box named `field`. */
export function dialogFailure(e: unknown, field: string): { text: string; field: boolean } {
  if (isApiError(e)) {
    const own = e.data.fields?.[field];
    return { text: own ?? e.data.message, field: own !== undefined };
  }
  return { text: errorMessage(e), field: false };
}
