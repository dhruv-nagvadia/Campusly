import { describe, expect, it } from 'vitest';
import { changeCount, checkRows, moveRow, rowErrorsFromServer, toInput, type DraftRow } from './planDraft';

const row = (chapterId: string, start = '', end = '', extra: Partial<DraftRow> = {}): DraftRow => ({ chapterId, start, end, excluded: false, excludeReason: '', ...extra });

describe('plan draft helpers', () => {
  it('asks for both dates or none, and keeps end after start inside the year', () => {
    const rows = [row('a', '2026-11-02', ''), row('b', '2026-11-10', '2026-11-03'), row('c', '2026-03-01', '2026-11-03'), row('d'), row('e', '2026-11-03', '2026-11-10')];
    const errors = checkRows(rows, '2026-04-01', '2027-03-31');
    expect(errors['a']?.end).toBe('Enter both dates, or clear both.');
    expect(errors['b']?.end).toBe('End cannot be before the start.');
    expect(errors['c']?.start).toContain('Use a date from');
    expect(errors['d']).toBeUndefined();
    expect(errors['e']).toBeUndefined();
  });

  it('does not check the dates of a chapter that is not for this division', () => {
    expect(checkRows([row('a', '2026-11-10', '', { excluded: true })], '2026-04-01', '2027-03-31')).toEqual({});
  });

  it('moves a row and ignores moves outside the list', () => {
    const rows = [row('a'), row('b'), row('c')];
    expect(moveRow(rows, 0, 1).map((r) => r.chapterId)).toEqual(['b', 'a', 'c']);
    expect(moveRow(rows, 2, 3)).toBe(rows);
    expect(moveRow(rows, 0, -1)).toBe(rows);
  });

  it('hands the original order numbers out again in the new sequence', () => {
    const moved = moveRow([row('a', '2026-11-02', '2026-11-05'), row('b')], 0, 1);
    const input = toInput(moved, [3, 5]);
    expect(input.map((c) => [c.chapterId, c.order])).toEqual([['b', 3], ['a', 5]]);
    expect(input[1]).toMatchObject({ start: '2026-11-02', end: '2026-11-05', excluded: false });
    expect(input[0]).toMatchObject({ start: null, end: null });
  });

  it('sends no dates for an excluded chapter, with its reason', () => {
    const [c] = toInput([row('a', '2026-11-02', '2026-11-05', { excluded: true, excludeReason: 'Taught in Class 6' })], [1]);
    expect(c).toMatchObject({ start: null, end: null, excluded: true, reason: 'Taught in Class 6' });
  });

  it('counts changed chapters and a different order', () => {
    const base = [row('a', '2026-11-02', '2026-11-05'), row('b'), row('c')];
    expect(changeCount(base, base)).toBe(0);
    expect(changeCount(base, [row('a', '2026-11-03', '2026-11-05'), row('b'), row('c')])).toBe(1);
    expect(changeCount(base, moveRow(base, 1, 2))).toBe(1);
  });

  it('lays server field messages on the chapter at that position', () => {
    const sent = [row('a'), row('b')];
    expect(rowErrorsFromServer({ 'chapters.1.end': 'Not a teaching date.', 'chapters.9.end': 'x', other: 'y' }, sent)).toEqual({ b: { end: 'Not a teaching date.' } });
  });
});
