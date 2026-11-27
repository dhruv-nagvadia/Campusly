import { describe, expect, it } from 'vitest';
import {
  behaviourConcerns,
  behaviourOf,
  checkPeriod,
  counts,
  inWindow,
  isMonth,
  isRepeated,
  LIST_LIMIT,
  monthOfDay,
  monthsBetween,
  monthTitle,
  mostAppreciated,
  pointOf,
  tallyByStudent,
  totalsOf,
  windowOf,
  type BehaviourFact,
  type RankRow,
} from './behaviour';

let seq = 0;
const fact = (studentId: string, category: BehaviourFact['category'], status: BehaviourFact['status'], day: string, yearId = 'y1'): BehaviourFact => ({ noteId: `n${++seq}`, studentId, yearId, category, status, day });

describe('points of one note (BL1)', () => {
  it('gives +1 for a Sent Appreciation, -1 for a Sent Behaviour and 0 for everything else', () => {
    expect(pointOf({ category: 'appreciation', status: 'sent' })).toBe(1);
    expect(pointOf({ category: 'behaviour', status: 'sent' })).toBe(-1);
    for (const c of ['academic', 'health', 'general'] as const) expect(pointOf({ category: c, status: 'sent' })).toBe(0);
    for (const s of ['awaiting', 'returned', 'withdrawn'] as const) {
      expect(pointOf({ category: 'appreciation', status: s })).toBe(0);
      expect(pointOf({ category: 'behaviour', status: s })).toBe(0);
    }
  });

  it('says which notes count at all', () => {
    expect(counts({ category: 'appreciation', status: 'sent' })).toBe(true);
    expect(counts({ category: 'academic', status: 'sent' })).toBe(false);
    expect(counts({ category: 'behaviour', status: 'withdrawn' })).toBe(false);
  });

  it('adds the points of a list of notes', () => {
    const list = [fact('a', 'appreciation', 'sent', '2026-08-01'), fact('a', 'appreciation', 'sent', '2026-08-02'), fact('a', 'behaviour', 'sent', '2026-08-03'), fact('a', 'behaviour', 'withdrawn', '2026-08-04'), fact('a', 'general', 'sent', '2026-08-05')];
    expect(totalsOf(list)).toEqual({ appreciation: 2, behaviour: 1, points: 1 });
    expect(totalsOf([])).toEqual({ appreciation: 0, behaviour: 0, points: 0 });
  });

  it('lets two notes on one day both count', () => {
    expect(totalsOf([fact('a', 'behaviour', 'sent', '2026-08-01'), fact('a', 'behaviour', 'sent', '2026-08-01')]).points).toBe(-2);
  });
});

describe('behaviourOf (BL4, the hook of the report card remarks)', () => {
  const facts = [
    fact('a', 'appreciation', 'sent', '2026-07-10'),
    fact('a', 'behaviour', 'sent', '2026-09-02'),
    fact('a', 'academic', 'sent', '2026-09-03'),
    fact('a', 'appreciation', 'withdrawn', '2026-09-04'),
    fact('a', 'behaviour', 'awaiting', '2026-09-05'),
    fact('a', 'appreciation', 'sent', '2025-09-05', 'y0'),
    fact('b', 'appreciation', 'sent', '2026-09-06'),
  ];

  it('returns the points of one student for one year with the Sent notes, oldest first', () => {
    const r = behaviourOf(facts, 'a', 'y1');
    expect(r).toMatchObject({ studentId: 'a', yearId: 'y1', appreciation: 1, behaviour: 1, points: 0 });
    expect(r.notes.map((n) => n.day)).toEqual(['2026-07-10', '2026-09-02', '2026-09-03']);
    expect(r.notes.map((n) => n.point)).toEqual([1, -1, 0]);
  });

  it('leaves out withdrawn, waiting and returned notes, other years and other children', () => {
    const r = behaviourOf(facts, 'a', 'y1');
    expect(r.notes.some((n) => n.status !== 'sent')).toBe(false);
    expect(r.notes.some((n) => n.yearId !== 'y1' || n.studentId !== 'a')).toBe(false);
    expect(behaviourOf(facts, 'a', 'y0').points).toBe(1);
    expect(behaviourOf(facts, 'zz', 'y1')).toMatchObject({ points: 0, notes: [] });
  });

  it('reads one term or one month', () => {
    const term = { start: '2026-07-01', end: '2026-08-31' };
    expect(behaviourOf(facts, 'a', 'y1', windowOf({ term })).points).toBe(1);
    expect(behaviourOf(facts, 'a', 'y1', windowOf({ month: '2026-09' })).points).toBe(-1);
    expect(behaviourOf(facts, 'a', 'y1', windowOf({ month: '2026-09' })).notes).toHaveLength(2);
  });
});

describe('windows and months', () => {
  it('includes both ends of a window and leaves an open end open', () => {
    expect(inWindow('2026-07-01', { from: '2026-07-01', to: '2026-07-31' })).toBe(true);
    expect(inWindow('2026-07-31', { from: '2026-07-01', to: '2026-07-31' })).toBe(true);
    expect(inWindow('2026-08-01', { from: '2026-07-01', to: '2026-07-31' })).toBe(false);
    expect(inWindow('2020-01-01', {})).toBe(true);
    expect(inWindow('2020-01-01', undefined)).toBe(true);
    expect(windowOf({})).toBeUndefined();
  });

  it('works out months across a year end', () => {
    expect(monthsBetween('2026-04', '2026-04')).toEqual(['2026-04']);
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
    expect(monthsBetween('2026-05', '2026-04')).toEqual([]);
    expect(monthOfDay('2026-10-20')).toBe('2026-10');
    expect(monthTitle('2026-10')).toBe('October 2026');
    expect(isMonth('2026-13')).toBe(false);
    expect(isMonth('2026-9')).toBe(false);
    expect(isMonth('2026-09')).toBe(true);
  });

  it('refuses a term and a month together, a bad month and an unknown term', () => {
    expect(checkPeriod({ month: '2026-09', termId: 't1' }, ['t1'])).toEqual({ month: 'Choose a term or a month, not both.' });
    expect(checkPeriod({ month: 'sept' }, [])).toEqual({ month: 'Choose a month.' });
    expect(checkPeriod({ termId: 'tx' }, ['t1'])).toEqual({ termId: 'Choose a term of this year.' });
    expect(checkPeriod({ month: '2026-09' }, ['t1'])).toEqual({});
    expect(checkPeriod({ termId: 't1' }, ['t1'])).toEqual({});
    expect(checkPeriod({}, [])).toEqual({});
  });
});

describe('tallies and the two lists (BL3)', () => {
  const row = (name: string, appreciation: number, behaviour: number): RankRow => ({ studentId: name, name, appreciation, behaviour, points: appreciation - behaviour });

  it('tallies per student inside a window, counting only Sent Appreciation and Behaviour', () => {
    const facts = [
      fact('a', 'appreciation', 'sent', '2026-07-10'),
      fact('a', 'appreciation', 'sent', '2026-09-10'),
      fact('b', 'behaviour', 'sent', '2026-09-11'),
      fact('c', 'general', 'sent', '2026-09-11'),
      fact('d', 'appreciation', 'withdrawn', '2026-09-11'),
    ];
    const all = tallyByStudent(facts);
    expect([...all.keys()].sort()).toEqual(['a', 'b']);
    expect(all.get('a')).toEqual({ appreciation: 2, behaviour: 0, points: 2 });
    expect(tallyByStudent(facts, { from: '2026-09-01', to: '2026-09-30' }).get('a')).toEqual({ appreciation: 1, behaviour: 0, points: 1 });
  });

  it('lists the most appreciated: only children with an Appreciation note, most first, then points, then name', () => {
    const rows = [row('Zoya', 2, 0), row('Aman', 2, 0), row('Meera', 3, 2), row('Nil', 0, 4), row('Ravi', 2, 1)];
    expect(mostAppreciated(rows).map((r) => r.name)).toEqual(['Meera', 'Aman', 'Zoya', 'Ravi']);
  });

  it('lists the concerns: only children with a Behaviour note, most first, then lower points, then name', () => {
    const rows = [row('Zoya', 0, 2), row('Aman', 1, 2), row('Meera', 0, 1), row('Star', 5, 0), row('Ravi', 0, 3)];
    expect(behaviourConcerns(rows).map((r) => r.name)).toEqual(['Ravi', 'Zoya', 'Aman', 'Meera']);
  });

  it('cuts each list at ten children', () => {
    const rows = Array.from({ length: 14 }, (_, i) => row(`Child ${String(i).padStart(2, '0')}`, 14 - i, 0));
    expect(LIST_LIMIT).toBe(10);
    expect(mostAppreciated(rows)).toHaveLength(10);
    expect(mostAppreciated(rows, 3)).toHaveLength(3);
    expect(behaviourConcerns(rows.map((r) => row(r.name, 0, r.appreciation)))).toHaveLength(10);
  });

  it('calls two Behaviour notes a repeat', () => {
    expect(isRepeated(1)).toBe(false);
    expect(isRepeated(2)).toBe(true);
    expect(isRepeated(5)).toBe(true);
  });
});
