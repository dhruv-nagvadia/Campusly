import { describe, expect, it } from 'vitest';
import type { ChatMessageDto } from '@/api/dto/chat';
import { bubbleName, dayLabel, failureOf, groupByDay, hhmm, tickOf } from './chatThreadText';

const at = (y: number, mo: number, d: number, h = 12, mi = 0): number => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = at(2026, 10, 23, 15, 0);

const message = (over: Partial<ChatMessageDto> = {}): ChatMessageDto => ({
  id: 'm1',
  side: 'parent',
  mine: true,
  senderName: 'Nirav Sharma',
  text: 'Hello',
  sentAt: at(2026, 10, 23, 14, 5),
  heldUntil: null,
  deliveredAt: at(2026, 10, 23, 14, 5),
  readAt: null,
  state: 'delivered',
  reported: false,
  canReport: false,
  ...over,
});

describe('chat thread text', () => {
  it('writes day headings as Today, Yesterday or a date', () => {
    expect(dayLabel(at(2026, 10, 23, 8), NOW)).toBe('Today');
    expect(dayLabel(at(2026, 10, 22, 23), NOW)).toBe('Yesterday');
    expect(dayLabel(at(2026, 10, 20), NOW)).toBe('20 Oct 2026');
  });

  it('groups messages by calendar day, keeping the order', () => {
    const items = [at(2026, 10, 21, 9), at(2026, 10, 21, 17), at(2026, 10, 23, 8)];
    const groups = groupByDay(items, (x) => x, NOW);
    expect(groups.map((g) => [g.label, g.items.length])).toEqual([
      ['21 Oct 2026', 2],
      ['Today', 1],
    ]);
  });

  it('writes a held message time as 24-hour hh:mm', () => {
    expect(hhmm(at(2026, 10, 24, 7, 0))).toBe('07:00');
    expect(hhmm(at(2026, 10, 24, 16, 5))).toBe('16:05');
  });

  it('works out the tick state of an own message', () => {
    expect(tickOf(message())).toMatchObject({ kind: 'delivered', label: 'Delivered', detail: null });
    expect(tickOf(message({ state: 'read', readAt: at(2026, 10, 23, 14, 9) }))).toMatchObject({ kind: 'read', label: 'Read' });
    expect(tickOf(message({ state: 'held', deliveredAt: null, heldUntil: at(2026, 10, 24, 7) }))).toMatchObject({ kind: 'sent', label: 'Sent', detail: 'Delivered at 07:00' });
    expect(tickOf(message(), 'sending').kind).toBe('sending');
    expect(tickOf(message(), 'failed').label).toBe('Not sent. Try again.');
  });

  it('names a bubble for a screen reader with the sender, time, state and report mark', () => {
    expect(bubbleName(message(), tickOf(message()))).toBe('Nirav Sharma, 2:05 pm, Delivered');
    const theirs = message({ mine: false, senderName: 'Isha Menon', reported: true });
    expect(bubbleName(theirs, null)).toBe('Isha Menon, 2:05 pm, Reported');
  });

  it('tells a server answer from a lost connection', () => {
    const refused = failureOf({ status: 400, data: { code: 'PHONE_NUMBER_NOT_ALLOWED', message: 'No numbers', fields: { text: 'Phone numbers cannot be sent in chat.' } } });
    expect(refused).toMatchObject({ answered: true, stale: false, textError: 'Phone numbers cannot be sent in chat.' });
    expect(failureOf({ status: 409, data: { code: 'THREAD_CLOSED', message: 'Closed' } })).toMatchObject({ answered: true, stale: true, textError: null });
    expect(failureOf(new Error('offline'))).toMatchObject({ answered: false, stale: false });
  });
});
