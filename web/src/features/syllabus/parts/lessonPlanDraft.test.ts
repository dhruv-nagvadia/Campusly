import { describe, expect, it } from 'vitest';
import type { LessonPlanFormLineDto } from '@/api/dto/lessonPlans';
import { copiedDrafts, draftOfLine, draftsOf, fieldErrors, isDirty, lengthProblems, pickChapter, submitProblems, toSaveInput } from './lessonPlanDraft';

const line = (over: Partial<LessonPlanFormLineDto> = {}): LessonPlanFormLineDto => ({
  key: 'd1:s1',
  divisionId: 'd1',
  divisionLabel: '7-B',
  classLabel: 'Class 7',
  subjectId: 's1',
  subjectName: 'Mathematics',
  stream: '',
  streamLabel: null,
  periods: 5,
  chapterId: 'c5',
  chapterNumber: 5,
  chapterName: 'Linear equations',
  unitName: 'Algebra',
  topic: 'Solving by trial',
  method: '',
  activity: '',
  homework: '',
  noClass: false,
  noClassReason: null,
  prefilled: true,
  syllabusState: 'published',
  chapterRequired: true,
  chapters: [
    { chapterId: 'c5', number: 5, unitName: 'Algebra', name: 'Linear equations', status: 'in_progress', plannedStart: null, plannedEnd: null, isNow: true, nextTopic: 'Solving by trial' },
    { chapterId: 'c6', number: 6, unitName: 'Algebra', name: 'Ratio', status: 'planned', plannedStart: null, plannedEnd: null, isNow: false, nextTopic: 'What is a ratio' },
  ],
  ...over,
});

describe('lesson plan form drafts', () => {
  it('is not dirty until something differs from what the server sent', () => {
    const lines = [line()];
    expect(isDirty(lines, draftsOf(lines, {}))).toBe(false);
    const d = draftOfLine(lines[0]!);
    expect(isDirty(lines, draftsOf(lines, { 'd1:s1': { ...d, method: 'Pair work' } }))).toBe(true);
    expect(isDirty(lines, draftsOf(lines, { 'd1:s1': d }))).toBe(false);
  });

  it('picking a chapter fills the topic only when it was empty or still the suggested one', () => {
    const l = line();
    const d = draftOfLine(l);
    expect(pickChapter(l, d, 'c6').topic).toBe('What is a ratio');
    expect(pickChapter(l, { ...d, topic: 'My own topic' }, 'c6').topic).toBe('My own topic');
    expect(pickChapter(l, { ...d, topic: '' }, 'c6').topic).toBe('What is a ratio');
  });

  it('Submit needs topic, method, the chapter and a reason for No class; a Draft checks length only', () => {
    const lines = [line({ key: 'a', topic: '' }), line({ key: 'b', topic: 'x', method: 'y', chapterId: null }), line({ key: 'c' })];
    const drafts = draftsOf(lines, { c: { ...draftOfLine(lines[2]!), noClass: true } });
    const found = submitProblems(lines, drafts, 500);
    expect(found['a|topic']).toBe('Write the topic.');
    expect(found['a|method']).toBe('Write the teaching method.');
    expect(found['b|chapterId']).toBe('Choose the chapter.');
    expect(found['c|noClassReason']).toBe('Choose a reason.');
    expect(found['c|topic']).toBeUndefined();
    expect(lengthProblems(lines, drafts, 500)).toEqual({});
    expect(lengthProblems([line({ topic: 'x'.repeat(501) })], draftsOf([line({ topic: 'x'.repeat(501) })], {}), 500)['d1:s1|topic']).toContain('500');
  });

  it('a block with no chapter required needs no chapter', () => {
    const l = line({ chapterId: null, chapterRequired: false, syllabusState: 'not_published', chapters: [], method: 'Talk' });
    expect(submitProblems([l], draftsOf([l], {}), 500)).toEqual({});
  });

  it('builds the request with every block, trimmed, and sends no reason unless No class', () => {
    const lines = [line({ method: ' Pair work ' }), line({ key: 'd2:s1', divisionId: 'd2' })];
    const body = toSaveInput('2026-10-26', lines, draftsOf(lines, {}), true, 'req_1');
    expect(body.submit).toBe(true);
    expect(body.lines).toHaveLength(2);
    expect(body.lines[0]).toMatchObject({ divisionId: 'd1', subjectId: 's1', chapterId: 'c5', method: 'Pair work', noClass: false, noClassReason: null });
    expect(body.clientRequestId).toBe('req_1');
  });

  it('maps server field paths back to blocks and leaves the rest for the alert', () => {
    const lines = [line({ key: 'a' }), line({ key: 'b' })];
    const { errors, rest } = fieldErrors({ 'lines.1.topic': 'Write the topic.', week: 'Choose a week.', 'lines.9.topic': 'x' }, lines);
    expect(errors).toEqual({ 'b|topic': 'Write the topic.' });
    expect(rest).toEqual(['Choose a week.', 'x']);
  });

  it('copy keeps only blocks the form has', () => {
    const lines = [line({ key: 'a' })];
    const out = copiedDrafts([line({ key: 'a', method: 'Old' }), line({ key: 'zz' })], lines);
    expect(Object.keys(out)).toEqual(['a']);
    expect(out.a?.method).toBe('Old');
  });
});
