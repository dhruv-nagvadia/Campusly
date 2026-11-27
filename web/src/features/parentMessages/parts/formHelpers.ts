import type { ParentAnswerState, ParentCircularRowDto } from '@/api/dto/communication';
import type { ParentAnswerItemDto } from '@/api/dto/communicationForms';
import { formatDate, formatDateTime } from '@/lib/format';

/** Flow 14a-2, screen a13: shared words and small rules of the answer block, the list marker and the Home card. */

/** "14 Oct 2026" from a yyyy-mm-dd date, read as a local calendar day (never shifted by a time zone). */
export function dayText(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return formatDate(new Date(y, m - 1, d));
}

/** Forms that still wait for an answer from the family (nothing or only some children answered, and not closed). */
export function awaitingCount(items: readonly Pick<ParentCircularRowDto, 'answerState'>[]): number {
  return items.filter((c) => c.answerState === 'needed' || c.answerState === 'partly').length;
}

export function awaitingText(count: number): string {
  return count === 1 ? '1 poll or form needs your answer.' : `${count} polls or forms need your answer.`;
}

export const ANSWER_MARKERS: Record<ParentAnswerState, { word: string; tone: 'warning' | 'success' | 'neutral' }> = {
  needed: { word: 'Answer needed', tone: 'warning' },
  partly: { word: 'Partly answered', tone: 'warning' },
  answered: { word: 'Answered', tone: 'success' },
  closed: { word: 'Closed', tone: 'neutral' },
};

/** The line under a saved answer: who gave it and when. Null when there is no answer. */
export function answeredLine(item: ParentAnswerItemDto): string | null {
  if (item.answer === null || item.at === null) return null;
  const when = formatDateTime(item.at);
  if (item.source === 'office') {
    return item.by ? `Paper slip signed by ${item.by}, recorded by the school office on ${when}.` : `Recorded by the school office on ${when}.`;
  }
  if (item.byMe || !item.by) return `You answered on ${when}.`;
  return `${item.by} answered on ${when}.`;
}

/** The key of one thing the family answers: the whole family for a poll, one child for a consent form. */
export function itemKey(item: ParentAnswerItemDto): string {
  return item.studentId ?? 'family';
}
