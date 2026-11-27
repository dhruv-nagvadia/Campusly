import { describe, expect, it } from 'vitest';
import type { DiaryRulesDto } from '@/api/dto/diary';
import {
  checkDiaryRules,
  checkDueDate,
  checkHomeworkAttachments,
  checkHomeworkText,
  checkRemark,
  checkSubmissionFiles,
  checkTaughtOn,
  classNumberOf,
  countSubmissions,
  DEFAULT_DIARY_RULES,
  dailyLimitWarning,
  diaryRulesPreview,
  dueStateOf,
  holdsPair,
  homeworkExpected,
  MB,
  meanPercent,
  missedInClass,
  noSchoolNotice,
  onlineOffered,
  postablePairs,
  seenPercent,
  submissionText,
} from './diary';

const rules: DiaryRulesDto = { ...DEFAULT_DIARY_RULES };
const file = (name: string, size = 1000, kind: 'photo' | 'pdf' = 'photo') => ({ name, size, kind });

describe('diary rules', () => {
  it('accepts the defaults', () => {
    expect(checkDiaryRules(DEFAULT_DIARY_RULES)).toEqual({});
  });

  it('names the field of each wrong value', () => {
    const bad = checkDiaryRules({ ...DEFAULT_DIARY_RULES, notSeenDays: 0, dailyLimit: 25, maxFileMb: 26, allowedTypes: [], onlineFromClass: 13, noteWriters: 'nobody' });
    expect(Object.keys(bad).sort()).toEqual(['allowedTypes', 'dailyLimit', 'maxFileMb', 'notSeenDays', 'noteWriters', 'onlineFromClass']);
  });

  it('lets the online class and the daily limit be off (null)', () => {
    expect(checkDiaryRules({ ...DEFAULT_DIARY_RULES, onlineFromClass: null, dailyLimit: null })).toEqual({});
  });

  it('writes a line for the online rule that follows the value', () => {
    expect(diaryRulesPreview(rules)[0]).toContain('Class 6 and above');
    expect(diaryRulesPreview({ ...rules, onlineFromClass: null })[0]).toContain('do not submit homework online');
  });
});

describe('classes and the online tick', () => {
  it('numbers the classes, and the KG classes as 0', () => {
    expect(classNumberOf('1')).toBe(1);
    expect(classNumberOf('12')).toBe(12);
    expect(classNumberOf('nursery')).toBe(0);
  });

  it('offers the online tick for homework from the configured class, never for classwork', () => {
    expect(onlineOffered(5, 'homework', rules)).toBe(false);
    expect(onlineOffered(6, 'homework', rules)).toBe(true);
    expect(onlineOffered(8, 'classwork', rules)).toBe(false);
    expect(onlineOffered(12, 'homework', { onlineFromClass: null })).toBe(false);
  });

  it('expects homework from Class 1, and from a later class when the rule says so', () => {
    expect(homeworkExpected(0, rules)).toBe(false);
    expect(homeworkExpected(1, rules)).toBe(true);
    expect(homeworkExpected(2, { homeworkFromClass: 3 })).toBe(false);
  });
});

describe('homework text and due date', () => {
  it('needs a title of 1 to 120 characters and instructions up to 2,000', () => {
    expect(checkHomeworkText('homework', '   ', '')).toEqual({ title: 'Give the homework a title' });
    expect(checkHomeworkText('classwork', '', '')).toEqual({ title: 'Give the classwork a title' });
    expect(checkHomeworkText('homework', 'x'.repeat(121), '')).toHaveProperty('title');
    expect(checkHomeworkText('homework', 'x'.repeat(120), 'y'.repeat(2000))).toEqual({});
    expect(checkHomeworkText('homework', 'ok', 'y'.repeat(2001))).toHaveProperty('instructions');
  });

  it('accepts today and later, refuses the past with DUE_PAST, and keeps the date inside the year', () => {
    expect(checkDueDate('2026-10-20', '2026-10-20', '2026-04-01', '2027-03-31')).toBeNull();
    expect(checkDueDate('2026-10-19', '2026-10-20', '2026-04-01', '2027-03-31')?.code).toBe('DUE_PAST');
    expect(checkDueDate('2027-04-01', '2026-10-20', '2026-04-01', '2027-03-31')?.code).toBe('VALIDATION_ERROR');
    expect(checkDueDate(undefined, '2026-10-20', '2026-04-01', '2027-03-31')?.message).toBe('Choose a due date');
  });

  it('allows classwork only on the offered school days', () => {
    const allowed = ['2026-10-20', '2026-10-19', '2026-10-17'];
    expect(checkTaughtOn('2026-10-17', allowed)).toBeNull();
    expect(checkTaughtOn('2026-10-16', allowed)).not.toBeNull();
    expect(checkTaughtOn(undefined, allowed)).not.toBeNull();
  });

  it('warns about the daily limit but only from the limit upwards', () => {
    expect(dailyLimitWarning(2, 3, '5-A')).toBeNull();
    expect(dailyLimitWarning(3, 3, '5-A')).toBe('5-A already has 3 homework items today.');
    expect(dailyLimitWarning(1, 1, '5-A')).toBe('5-A already has 1 homework item today.');
    expect(dailyLimitWarning(9, null, '5-A')).toBeNull();
  });

  it('words a Sunday and a holiday differently', () => {
    expect(noSchoolNotice('2026-10-18', 'Sunday')).toBe('18 Oct is a Sunday');
    expect(noSchoolNotice('2026-11-08', 'Diwali')).toBe('8 Nov is a holiday: Diwali');
  });

  it('gives the due state of a card', () => {
    expect(dueStateOf(null, '2026-10-20')).toBe('none');
    expect(dueStateOf('2026-10-21', '2026-10-20')).toBe('upcoming');
    expect(dueStateOf('2026-10-20', '2026-10-20')).toBe('today');
    expect(dueStateOf('2026-10-19', '2026-10-20')).toBe('past');
  });
});

describe('attachments and uploads', () => {
  it('limits the number, the type and the size of a teacher attachment', () => {
    expect(checkHomeworkAttachments([file('a.jpg'), file('b.pdf', 1000, 'pdf')], rules)).toBeNull();
    expect(checkHomeworkAttachments(Array.from({ length: 6 }, (_, n) => file(`p${n}.jpg`)), rules)?.code).toBe('ATTACHMENT_LIMIT');
    expect(checkHomeworkAttachments([file('virus.exe')], rules)?.code).toBe('FILE_INVALID');
    expect(checkHomeworkAttachments([file('big.jpg', 11 * MB)], rules)?.code).toBe('FILE_INVALID');
    expect(checkHomeworkAttachments([file('empty.jpg', 0)], rules)?.code).toBe('FILE_INVALID');
    expect(checkHomeworkAttachments([file('a.pdf', 1000, 'photo')], rules)?.code).toBe('FILE_INVALID');
  });

  it('follows the allowed types of the rules', () => {
    expect(checkHomeworkAttachments([file('a.png')], { ...rules, allowedTypes: ['PDF'] })?.code).toBe('FILE_INVALID');
  });

  it('takes one voice note up to the limit and a link that starts with http', () => {
    expect(checkHomeworkAttachments([{ kind: 'voice', name: 'v.m4a', size: 1000, durationSec: 60 }], rules)).toBeNull();
    expect(checkHomeworkAttachments([{ kind: 'voice', name: 'v.m4a', size: 1000, durationSec: 121 }], rules)?.code).toBe('FILE_INVALID');
    expect(checkHomeworkAttachments([{ kind: 'voice', name: 'a', size: 1, durationSec: 5 }, { kind: 'voice', name: 'b', size: 1, durationSec: 5 }], rules)?.code).toBe('ATTACHMENT_LIMIT');
    expect(checkHomeworkAttachments([{ kind: 'link', name: 'site', size: 0, url: 'https://example.org/x' }], rules)).toBeNull();
    expect(checkHomeworkAttachments([{ kind: 'link', name: 'site', size: 0, url: 'ftp://example.org/x' }], rules)?.code).toBe('FILE_INVALID');
  });

  it('lets a parent send up to 5 photos or one PDF, never both, never none', () => {
    expect(checkSubmissionFiles([])?.code).toBe('VALIDATION_ERROR');
    expect(checkSubmissionFiles([file('a.jpg'), file('b.png')])).toBeNull();
    expect(checkSubmissionFiles(Array.from({ length: 6 }, (_, n) => file(`p${n}.jpg`)))?.code).toBe('ATTACHMENT_LIMIT');
    expect(checkSubmissionFiles([file('a.pdf', 1000, 'pdf'), file('b.pdf', 1000, 'pdf')])?.code).toBe('ATTACHMENT_LIMIT');
    expect(checkSubmissionFiles([file('a.jpg'), file('b.pdf', 1000, 'pdf')])?.code).toBe('FILE_INVALID');
    expect(checkSubmissionFiles([file('a.jpg', 10 * MB + 1)])?.code).toBe('FILE_INVALID');
    expect(checkSubmissionFiles([file('a.gif')])?.code).toBe('FILE_INVALID');
  });

  it('needs a remark to ask for a redo, and at most 200 characters', () => {
    expect(checkRemark('', true)).toBe('Write what to do again');
    expect(checkRemark('', false)).toBeNull();
    expect(checkRemark('x'.repeat(201), false)).not.toBeNull();
  });
});

describe('seen and submitted figures', () => {
  it('cuts the seen percent down, so 100 means everyone', () => {
    expect(seenPercent(0, 0)).toBeNull();
    expect(seenPercent(37, 38)).toBe(97);
    expect(seenPercent(38, 38)).toBe(100);
    expect(seenPercent(19, 38)).toBe(50);
  });

  it('averages the percents and skips an empty list', () => {
    expect(meanPercent([])).toBeNull();
    expect(meanPercent([50, 100])).toBe(75);
  });

  it('counts the submission states', () => {
    expect(
      countSubmissions([
        { status: 'submitted', late: false },
        { status: 'reviewed', late: true },
        { status: 'redo', late: false },
        { status: 'submitted', late: true },
      ]),
    ).toEqual({ submitted: 4, toReview: 2, reviewed: 1, redo: 1, late: 2 });
  });

  it('words the submitted column', () => {
    expect(submissionText('homework', true, 24, 38)).toBe('24/38 submitted');
    expect(submissionText('homework', false, 0, 38)).toBe('In notebook');
    expect(submissionText('classwork', false, 0, 38)).toBe('');
  });

  it('marks Missed in class for Absent and Leave only', () => {
    expect(missedInClass('A')).toBe(true);
    expect(missedInClass('LV')).toBe(true);
    expect(missedInClass('L')).toBe(false);
    expect(missedInClass('H')).toBe(false);
    expect(missedInClass('P')).toBe(false);
    expect(missedInClass(undefined)).toBe(false);
  });
});

describe('the pairs of a teacher', () => {
  const allocations = [
    { divisionId: 'd1', subjectId: 's1', staffId: 'T1', from: '2026-04-01' },
    { divisionId: 'd2', subjectId: 's1', staffId: 'T1', from: '2026-04-01', to: '2026-10-01' },
    { divisionId: 'd3', subjectId: 's2', staffId: 'T1', from: '2026-11-01' },
    { divisionId: 'd1', subjectId: 's2', staffId: 'T2', from: '2026-04-01' },
  ];
  const cover = (over: Partial<{ date: string; divisionId: string; subjectId: string | null; substituteId: string | null; cover: string; status: string }> = {}) => ({
    date: '2026-10-20',
    divisionId: 'd9',
    subjectId: 's3',
    substituteId: 'T1',
    cover: 'Teacher',
    status: 'Planned',
    ...over,
  });

  it('holds the allocations that cover the date', () => {
    const pairs = postablePairs({ allocations, covers: [] }, 'T1', '2026-10-20');
    expect(pairs).toEqual([{ divisionId: 'd1', subjectId: 's1', cover: false }]);
  });

  it('holds a covered period for that date only', () => {
    const src = { allocations, covers: [cover()] };
    expect(postablePairs(src, 'T1', '2026-10-20').map((p) => `${p.divisionId}:${p.cover}`)).toEqual(['d1:false', 'd9:true']);
    expect(postablePairs(src, 'T1', '2026-10-21').map((p) => p.divisionId)).toEqual(['d1']);
  });

  it('ignores removed covers, covers by self-study and covers of other staff', () => {
    const src = { allocations: [], covers: [cover({ status: 'Removed' }), cover({ cover: 'Self study', divisionId: 'd8' }), cover({ substituteId: 'T2', divisionId: 'd7' }), cover({ subjectId: null, divisionId: 'd6' })] };
    expect(postablePairs(src, 'T1', '2026-10-20')).toEqual([]);
  });

  it('keeps the allocation when the same pair is also covered', () => {
    const pairs = postablePairs({ allocations, covers: [cover({ divisionId: 'd1', subjectId: 's1' })] }, 'T1', '2026-10-20');
    expect(pairs).toEqual([{ divisionId: 'd1', subjectId: 's1', cover: false }]);
  });

  it('finds a pair by division and subject', () => {
    const pairs = postablePairs({ allocations, covers: [] }, 'T1', '2026-10-20');
    expect(holdsPair(pairs, 'd1', 's1')).toBeDefined();
    expect(holdsPair(pairs, 'd1', 's2')).toBeUndefined();
  });
});
