import { describe, expect, it } from 'vitest';
import {
  CHAT_FALLBACK_MINUTES,
  CHAT_TEXT_MAX,
  CHAT_TEXTS,
  DEFAULT_CHAT_RULES,
  awayLineText,
  chatCsv,
  chatMessageState,
  chatNoticeText,
  chatPreview,
  chatRulesLines,
  chatStateText,
  chatTextProblem,
  chatThreadState,
  checkChatRules,
  cleanChatText,
  deskLineText,
  fallbackDueAt,
  hasPhoneNumber,
  isReleasable,
  optionalTextProblem,
  parentsLabel,
  reasonProblem,
  sentToday,
  teacherRoleLabel,
  unreadFor,
  visibleToSide,
  waitingSinceDay,
} from './chat';
import { checkRules, DEFAULT_RULES, quietEndAfter, rulesPreview } from './communication';

const MIN = 60_000;
const at = (iso: string): number => new Date(`${iso}:00+05:30`).getTime();
const dayOf = (t: number): string => new Date(t + 5.5 * 3_600_000).toISOString().slice(0, 10);

describe('phone numbers in a message (CH9)', () => {
  it('refuses an Indian mobile number in every usual form', () => {
    for (const t of ['call 9876543210', '+91 98765 43210', '+919876543210', '09876543210', '91-98765-43210', '98765.43210', '9 8 7 6 5 4 3 2 1 0', 'my number: 6123456789 ok', '919876543210']) {
      expect(hasPhoneNumber(t), t).toBe(true);
    }
  });
  it('lets numbers that are not a mobile number through', () => {
    for (const t of ['receipt 20260412345678', 'admission BOP/26/0412', 'page 12 to 40', 'amount 5000', '1234567890', '2026-10-21', 'Class 5-A, roll 12', '9876543210123']) {
      expect(hasPhoneNumber(t), t).toBe(false);
    }
  });
});

describe('the text of a message (CH8)', () => {
  it('refuses empty text and text of only spaces', () => {
    expect(chatTextProblem('')).toBe('Write a message');
    expect(chatTextProblem('   \n  ')).toBe('Write a message');
    expect(chatTextProblem(undefined)).toBe('Write a message');
  });
  it('accepts 1,000 characters and refuses 1,001', () => {
    expect(chatTextProblem('a'.repeat(CHAT_TEXT_MAX))).toBeNull();
    expect(chatTextProblem('a'.repeat(CHAT_TEXT_MAX + 1))).toBe(CHAT_TEXTS.messageTooLong);
  });
  it('counts a character, not a code unit', () => {
    expect(chatTextProblem('😀'.repeat(CHAT_TEXT_MAX))).toBeNull();
  });
  it('refuses a phone number after the other checks', () => {
    expect(chatTextProblem('Call me on 9876543210')).toBe(CHAT_TEXTS.phoneNumber);
  });
  it('keeps line breaks and trims the ends', () => {
    expect(cleanChatText('  one\r\ntwo  ')).toBe('one\ntwo');
    expect(cleanChatText(5)).toBe('');
  });
  it('cuts a preview to 80 characters on one line', () => {
    expect(chatPreview('a\n\nb   c')).toBe('a b c');
    expect(chatPreview('x'.repeat(200))).toHaveLength(80);
  });
});

describe('reasons and optional texts', () => {
  it('needs a reason of the right length', () => {
    expect(reasonProblem('abcd', 5, 300)).toBe('Say why (at least 5 characters).');
    expect(reasonProblem('abcde', 5, 300)).toBeNull();
    expect(reasonProblem('a'.repeat(301), 5, 300)).toBe('Use at most 300 characters.');
    expect(reasonProblem(undefined, 5, 300, 'Say why you are opening this chat')).toBe('Say why you are opening this chat (at least 5 characters).');
  });
  it('accepts a missing optional text and limits a given one', () => {
    expect(optionalTextProblem(undefined, 200)).toBeNull();
    expect(optionalTextProblem('', 200)).toBeNull();
    expect(optionalTextProblem('a'.repeat(200), 200)).toBeNull();
    expect(optionalTextProblem('a'.repeat(201), 200)).toBe('Use at most 200 characters.');
    expect(optionalTextProblem(7, 200)).toBe('Enter text.');
  });
});

describe('the state of a thread (CH5)', () => {
  const open = { closed: false, yearCurrent: true, teacherLeft: false, teaches: true };
  it('is open when nothing is wrong', () => expect(chatThreadState(open)).toBe('open'));
  it('is closed whatever else is true', () => expect(chatThreadState({ ...open, closed: true, teacherLeft: true })).toBe('closed'));
  it('is read only when the teacher left, stopped teaching the child or the year is not current', () => {
    expect(chatThreadState({ ...open, teacherLeft: true })).toBe('read_only');
    expect(chatThreadState({ ...open, teaches: false })).toBe('read_only');
    expect(chatThreadState({ ...open, yearCurrent: false })).toBe('read_only');
  });
  it('carries the fixed sentence of each state', () => {
    const f = { yearCurrent: true, teacherName: 'Isha Menon', childFirstName: 'Aarav' };
    expect(chatStateText('open', f)).toBeNull();
    expect(chatStateText('closed', f)).toBe('This chat is closed by the school.');
    expect(chatStateText('read_only', f)).toBe('Isha Menon no longer teaches Aarav. Start a chat with the new teacher.');
    expect(chatStateText('read_only', { ...f, yearCurrent: false })).toBe('This school year is closed. This chat is kept for reading.');
  });
});

describe('held, delivered and read; unread counts', () => {
  it('names the state of a message', () => {
    expect(chatMessageState({})).toBe('held');
    expect(chatMessageState({ deliveredAt: 1 })).toBe('delivered');
    expect(chatMessageState({ deliveredAt: 1, readAt: 2 })).toBe('read');
  });
  it('shows a side its own held messages and the other side only delivered ones', () => {
    expect(visibleToSide({ side: 'parent' }, 'parent')).toBe(true);
    expect(visibleToSide({ side: 'parent' }, 'teacher')).toBe(false);
    expect(visibleToSide({ side: 'parent', deliveredAt: 5 }, 'teacher')).toBe(true);
  });
  it('counts only delivered messages of the other side that are not read', () => {
    const m = [
      { side: 'teacher' as const, deliveredAt: 1 },
      { side: 'teacher' as const, deliveredAt: 2, readAt: 3 },
      { side: 'teacher' as const },
      { side: 'parent' as const, deliveredAt: 4 },
    ];
    expect(unreadFor(m, 'parent')).toBe(1);
    expect(unreadFor(m, 'teacher')).toBe(1);
  });
  it('releases a held message once its time has come, and only once', () => {
    expect(isReleasable({ heldUntil: 100 }, 99)).toBe(false);
    expect(isReleasable({ heldUntil: 100 }, 100)).toBe(true);
    expect(isReleasable({ heldUntil: 100, deliveredAt: 100 }, 200)).toBe(false);
    expect(isReleasable({}, 200)).toBe(false);
  });
});

describe('the WhatsApp or SMS note (CH13)', () => {
  const quiet = (t: number): number | null => quietEndAfter(t, '21:00', '07:00');
  it('is due 30 minutes after delivery', () => {
    expect(CHAT_FALLBACK_MINUTES).toBe(30);
    const d = at('2026-10-21T10:00');
    expect(fallbackDueAt(d, quiet)).toBe(d + 30 * MIN);
  });
  it('moves to the quiet end when the 30 minutes end inside the quiet hours', () => {
    expect(fallbackDueAt(at('2026-10-21T20:45'), quiet)).toBe(at('2026-10-22T07:00'));
    expect(fallbackDueAt(at('2026-10-21T20:20'), quiet)).toBe(at('2026-10-21T20:50'));
  });
  it('writes no message text and no child name', () => {
    const t = CHAT_TEXTS.notifyOutside('Isha Menon', 'Class teacher');
    expect(t).toBe('New message from Isha Menon (Class teacher). Open the app to read.');
    expect(CHAT_TEXTS.notifyOutsideSms('Demo School Bopal')).toBe('Demo School Bopal: you have a new chat message. Open the app to read.');
  });
});

describe('the daily limit and waiting for a reply', () => {
  it('counts messages of one side in one school day', () => {
    const m = [
      { side: 'parent' as const, sentAt: at('2026-10-21T09:00') },
      { side: 'parent' as const, sentAt: at('2026-10-21T23:50') },
      { side: 'parent' as const, sentAt: at('2026-10-20T23:50') },
      { side: 'teacher' as const, sentAt: at('2026-10-21T10:00') },
    ];
    expect(sentToday(m, 'parent', '2026-10-21', dayOf)).toBe(2);
    expect(sentToday(m, 'teacher', '2026-10-21', dayOf)).toBe(1);
  });
  it('finds the day the unanswered run of parent messages began', () => {
    const m = [
      { side: 'parent' as const, deliveredAt: at('2026-10-15T09:00') },
      { side: 'teacher' as const, deliveredAt: at('2026-10-15T11:00') },
      { side: 'parent' as const, deliveredAt: at('2026-10-17T08:00') },
      { side: 'parent' as const, deliveredAt: at('2026-10-19T08:00') },
    ];
    expect(waitingSinceDay(m, dayOf)).toBe('2026-10-17');
  });
  it('has no waiting day when the teacher answered last, or only held messages exist', () => {
    expect(waitingSinceDay([{ side: 'parent', deliveredAt: 1 }, { side: 'teacher', deliveredAt: 2 }], dayOf)).toBeNull();
    expect(waitingSinceDay([{ side: 'parent' }], dayOf)).toBeNull();
    expect(waitingSinceDay([], dayOf)).toBeNull();
  });
});

describe('labels and lines', () => {
  it('labels the parents and the teacher', () => {
    expect(parentsLabel(1, 'Aarav')).toBe('Parent of Aarav');
    expect(parentsLabel(2, 'Aarav')).toBe('Parents of Aarav');
    expect(teacherRoleLabel('class_teacher', [])).toBe('Class teacher');
    expect(teacherRoleLabel('co_class_teacher', [])).toBe('Co-class teacher');
    expect(teacherRoleLabel('subject_teacher', ['Mathematics'])).toBe('Mathematics teacher');
    expect(teacherRoleLabel('subject_teacher', ['Mathematics', 'Science'])).toBe('Mathematics and Science teacher');
    expect(teacherRoleLabel('subject_teacher', ['A', 'B', 'C'])).toBe('Subject teacher');
    expect(teacherRoleLabel('subject_teacher', [])).toBe('Subject teacher');
  });
  it('writes the desk line and the away line', () => {
    expect(deskLineText('08:00', '16:00')).toBe('Teachers usually reply on school days between 08:00 and 16:00.');
    expect(awayLineText('Isha Menon', '2026-10-25')).toBe('Isha Menon is on leave until 25 Oct.');
  });
  it('writes the notice by the oversight setting', () => {
    expect(chatNoticeText('any_thread')).toContain('Each time a leader opens a chat it is recorded.');
    expect(chatNoticeText('reported_only')).toContain('only if a message in it is reported');
    expect(chatNoticeText('any_thread').split('\n').length).toBeGreaterThanOrEqual(3);
    expect(chatNoticeText('any_thread')).toContain('kept as school records');
    expect(chatNoticeText('any_thread')).toContain('Phone numbers are never shared');
  });
});

describe('the four chat settings (CH6, CH19, CH22)', () => {
  it('has defaults that pass', () => {
    expect(checkChatRules(DEFAULT_CHAT_RULES)).toEqual({});
    expect(checkChatRules({})).toEqual({});
  });
  it('checks each field', () => {
    expect(checkChatRules({ chatOn: 'yes' }).chatOn).toBe('Choose On or Off.');
    expect(checkChatRules({ chatOversight: 'sometimes' }).chatOversight).toBe('Choose who can open a chat.');
    expect(checkChatRules({ chatDeskFrom: '8am' }).chatDeskFrom).toBe('Enter a time like 08:00.');
    expect(checkChatRules({ chatDeskTo: '25:00' }).chatDeskTo).toBe('Enter a time like 16:00.');
    expect(checkChatRules({ chatDeskFrom: '09:00', chatDeskTo: '09:00' }).chatDeskTo).toBe('Reply hours need two different times.');
    expect(checkChatRules({ chatDeskFrom: '16:00', chatDeskTo: '08:00' }).chatDeskTo).toBe('Reply hours must end after they start.');
  });
  it('joins the communication rules check and preview', () => {
    expect(checkRules(DEFAULT_RULES)).toEqual({});
    expect(checkRules({ ...DEFAULT_RULES, chatOn: 'x' }).chatOn).toBe('Choose On or Off.');
    expect(DEFAULT_RULES.chatDeskFrom).toBe('08:00');
    const lines = rulesPreview(DEFAULT_RULES);
    expect(lines.some((l) => l.startsWith('Parents can start a chat with the class teacher and the subject teachers. Leaders can open any chat and every opening is recorded.'))).toBe(true);
    expect(lines.some((l) => l === 'Teachers usually reply between 08:00 and 16:00. A message sent between 21:00 and 07:00 is delivered at 07:00.')).toBe(true);
  });
  it('words the preview for each setting', () => {
    const base = { ...DEFAULT_RULES };
    expect(chatRulesLines({ ...base, chatOn: false })).toHaveLength(1);
    expect(chatRulesLines({ ...base, parentsCanChat: false })[0]).toContain('Only teachers can start a chat.');
    expect(chatRulesLines({ ...base, chatWith: 'class_teacher' })[0]).toContain('with the class teacher.');
    expect(chatRulesLines({ ...base, chatOversight: 'reported_only' })[0]).toContain('only after a message in it is reported');
    expect(chatRulesLines({ ...base, chatDeskFrom: '09:30', chatDeskTo: '15:00' })[1]).toContain('between 09:30 and 15:00');
  });
});

describe('the CSV', () => {
  it('quotes commas, quotes and line breaks and defuses a formula', () => {
    const csv = chatCsv(['A', 'B'], [['x, y', 'say "hi"\nthere'], ['=SUM(A1)', '+1']]);
    expect(csv).toBe('A,B\n"x, y","say ""hi""\nthere"\n\'=SUM(A1),\'+1');
  });
});
