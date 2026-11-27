import { describe, expect, it } from 'vitest';
import type { UnitDto } from '@/api/dto/syllabus';
import { countsOf, diffOps, dropNotes, emptyChapter, emptyTopic, mapChapter, moveShown, problemsOf, suggestPeriods, toInput, toTree } from './tree';

const unit = (): UnitDto => ({
  id: 'u1',
  number: 1,
  name: 'Numbers',
  termId: null,
  chapters: [
    {
      id: 'c1',
      number: 1,
      name: 'Integers',
      periods: 8,
      status: 'active',
      dropReason: null,
      droppedBy: null,
      droppedAt: null,
      topics: [
        { id: 't1', name: 'Negative numbers', status: 'active' },
        { id: 't2', name: 'Addition', status: 'active' },
      ],
      outcomes: [{ id: 'o1', code: 'LO-1', text: 'Adds integers', topicIds: ['t2'] }],
      divisionsWithProgress: 2,
    },
    { id: 'c2', number: 2, name: 'Fractions', periods: 10, status: 'active', dropReason: null, droppedBy: null, droppedAt: null, topics: [], outcomes: [], divisionsWithProgress: 0 },
    { id: 'c3', number: 3, name: 'Decimals', periods: 6, status: 'dropped', dropReason: 'Moved to Class 8', droppedBy: 'A', droppedAt: 1, topics: [], outcomes: [], divisionsWithProgress: 0 },
  ],
});

describe('syllabus tree', () => {
  it('counts only active chapters and topics', () => {
    expect(countsOf(toTree([unit()]))).toEqual({ units: 1, chapters: 2, topics: 2, outcomes: 1, periods: 18 });
  });

  it('sends active nodes with ids kept and links outcomes by id', () => {
    const [u] = toInput(toTree([unit()]));
    expect(u?.chapters.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(u?.chapters[0]?.outcomes[0]).toMatchObject({ id: 'o1', topicIds: ['t2'], topicNames: [] });
  });

  it('checks names and periods with keys, and asks Published chapters for periods', () => {
    const tree = mapChapter(toTree([unit()]), 'c2', (c) => ({ ...c, name: 'integers', periods: '' }));
    const draft = problemsOf(tree, new Set(), false);
    expect(draft.fields['c2.name']).toBeTruthy();
    expect(draft.fields['c2.periods']).toBeUndefined();
    expect(problemsOf(tree, new Set(), true).fields['c2.periods']).toBe('Enter the periods');
  });

  it('makes no ops when nothing changed', () => {
    expect(diffOps(toTree([unit()]), toTree([unit()]))).toEqual([]);
  });

  it('turns edits into ops in a valid order', () => {
    const base = toTree([unit()]);
    let t = mapChapter(base, 'c1', (c) => ({ ...c, name: 'Whole numbers', periods: '9', topics: [...c.topics, { ...emptyTopic(), name: 'Subtraction' }] }));
    t = t.map((u) => ({ ...u, chapters: moveShown(u.chapters, 'c2', -1, (c) => c.status === 'active') }));
    t = t.map((u) => ({ ...u, chapters: [...u.chapters, { ...emptyChapter(), name: 'Algebra', periods: '12', topics: [{ ...emptyTopic(), name: 'Variables' }] }] }));
    const ops = diffOps(base, t).map((c) => c.op);
    expect(ops.map((o) => o.op)).toEqual(['rename', 'set_periods', 'move', 'add_topic', 'add_chapter']);
    expect(ops[2]).toMatchObject({ op: 'move', target: 'chapter', id: 'c2', toIndex: 0 });
    expect(ops[4]).toMatchObject({ op: 'add_chapter', unitId: 'u1', name: 'Algebra', periods: 12, topics: ['Variables'] });
  });

  it('turns a drop into a drop op and says how many divisions it touches', () => {
    const base = toTree([unit()]);
    const t = mapChapter(base, 'c1', (c) => ({ ...c, status: 'dropped' }));
    expect(diffOps(base, t).map((c) => c.op)).toEqual([{ op: 'drop_chapter', chapterId: 'c1' }]);
    expect(dropNotes(base, t)).toEqual([{ chapterId: 'c1', chapterName: 'Integers', divisions: 2 }]);
  });

  it('does not move a chapter past a dropped one in the way it counts places', () => {
    const base = toTree([unit()]);
    const t = base.map((u) => ({ ...u, chapters: moveShown(u.chapters, 'c1', 1, (c) => c.status === 'active') }));
    expect(t[0]?.chapters.map((c) => c.key)).toEqual(['c2', 'c1', 'c3']);
  });

  it('shares yearly periods over chapters with none', () => {
    const base = toTree([unit()]);
    const blank = mapChapter(base, 'c2', (c) => ({ ...c, periods: '' }));
    const { tree, filled } = suggestPeriods(blank, 38);
    expect(filled).toBe(1);
    expect(tree[0]?.chapters[1]?.periods).toBe('30');
  });
});
