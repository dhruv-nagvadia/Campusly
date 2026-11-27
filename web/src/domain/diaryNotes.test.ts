import { describe, expect, it } from 'vitest';
import { ACTION_TYPES, DEFAULT_MATRIX, isPeopleAction, noteLimitsOf, SHORT_REASON_ACTIONS } from './approvals';
import {
  acknowledgedPercent,
  APPROVAL_BANNER,
  APPROVER_WORDS,
  behaviourPointOf,
  behaviourPoints,
  BEHAVIOUR_BANNER,
  categoryBanner,
  checkBlock,
  checkMessage,
  checkNoteText,
  checkPhoneRemark,
  checkReply,
  checkTemplateText,
  fillName,
  firstNameOf,
  isCategory,
  isEditable,
  isLanguage,
  isNotSeenLong,
  isUndelivered,
  maskedMobile,
  needsApproval,
  NOTE_CATEGORIES,
  NOTE_TEXT_MAX,
  NOTE_TEXTS,
  previewOf,
  PREVIEW_MAX,
  repliesLeft,
  REPLIES_PER_DAY,
  schoolDaysAfter,
  scriptOf,
  seenStateOf,
  sentMessage,
  shortDayOf,
} from './diaryNotes';

describe('categories and approval (NT4)', () => {
  it('has the five categories and knows them', () => {
    expect(NOTE_CATEGORIES).toEqual(['appreciation', 'academic', 'behaviour', 'health', 'general']);
    expect(isCategory('health')).toBe(true);
    expect(isCategory('counselling')).toBe(false);
    expect(isLanguage('gu')).toBe(true);
    expect(isLanguage('fr')).toBe(false);
  });

  it('needs a check only for the categories in the rule, never Appreciation or General', () => {
    expect(needsApproval('behaviour', ['behaviour'])).toBe(true);
    expect(needsApproval('health', ['behaviour'])).toBe(false);
    expect(needsApproval('academic', ['academic', 'behaviour', 'health'])).toBe(true);
    // a rule that lists Appreciation or General is ignored (the contract refuses it too)
    expect(needsApproval('appreciation', ['appreciation' as never])).toBe(false);
    expect(needsApproval('general', ['general' as never])).toBe(false);
  });

  it('carries the standing line on Behaviour only', () => {
    expect(categoryBanner('behaviour')).toBe(BEHAVIOUR_BANNER);
    expect(categoryBanner('health')).toBeNull();
  });
});

describe('text, script and {n} (NT3)', () => {
  it('reads the script of a text', () => {
    expect(scriptOf('Aarav did well today')).toBe('en');
    expect(scriptOf('આરવે આજે સારું કામ કર્યું')).toBe('gu');
    expect(scriptOf('आरव ने आज अच्छा काम किया')).toBe('hi');
    expect(scriptOf('')).toBe('en');
  });

  it('picks the script with more letters when two are mixed', () => {
    expect(scriptOf('આરવ आ')).toBe('gu');
  });

  it('replaces {n} with the first name, every time', () => {
    expect(fillName('{n} was late. Please talk to {n}.', 'Aarav')).toBe('Aarav was late. Please talk to Aarav.');
    expect(fillName('No name here', 'Aarav')).toBe('No name here');
    expect(fillName('Hello {N}', 'Om')).toBe('Hello Om');
  });

  it('takes the first word of a name', () => {
    expect(firstNameOf('Aarav Kumar Sharma')).toBe('Aarav');
    expect(firstNameOf('  Om ')).toBe('Om');
  });

  it('wants 8 to 1,000 characters unless a voice note is attached', () => {
    expect(checkNoteText('', undefined, 120).text).toBe('Write the note');
    expect(checkNoteText('Short', undefined, 120).text).toContain('at least 8');
    expect(checkNoteText('x'.repeat(NOTE_TEXT_MAX + 1), undefined, 120).text).toContain('at most');
    expect(checkNoteText('x'.repeat(NOTE_TEXT_MAX), undefined, 120)).toEqual({});
    expect(checkNoteText('', { durationSec: 30 }, 120)).toEqual({});
    expect(checkNoteText('Short', { durationSec: 30 }, 120).text).toContain('at least 8');
  });

  it('limits the voice note to the rule', () => {
    expect(checkNoteText('', { durationSec: 121 }, 120).voice).toContain('120 seconds');
    expect(checkNoteText('', { durationSec: 0 }, 120).voice).toBeDefined();
    expect(checkNoteText('', { durationSec: 120 }, 120)).toEqual({});
  });

  it('checks a reply, a phone remark and a template', () => {
    expect(checkReply('')).toBe('Write a reply');
    expect(checkReply('Thanks')).toBeNull();
    expect(checkReply('x'.repeat(1001))).toContain('at most');
    expect(checkPhoneRemark('ok')).toContain('at least 5');
    expect(checkPhoneRemark('Spoke to the mother')).toBeNull();
    expect(checkPhoneRemark('x'.repeat(301))).toContain('at most');
    expect(checkTemplateText('short')).toContain('at least 8');
    expect(checkTemplateText('{n} did well today')).toBeNull();
    expect(checkTemplateText('x'.repeat(301))).toContain('at most');
  });

  it('cuts a preview at 120 characters', () => {
    expect(previewOf('Short note')).toBe('Short note');
    const long = previewOf('word '.repeat(60));
    expect(long.length).toBeLessThanOrEqual(PREVIEW_MAX);
    expect(long.endsWith('…')).toBe(true);
  });

  it('shows the first five digits of a mobile number and never the rest', () => {
    expect(maskedMobile('9825070001')).toBe('98250 XXXXX');
    expect(maskedMobile('9825070001')).not.toContain('70001');
    expect(maskedMobile('')).toBe('XXXXX');
  });
});

describe('Do not send notes (BR-30-07)', () => {
  it('needs a reason of 5 to 200 characters when switched on', () => {
    expect(checkBlock(true, '', undefined).reason).toBe('Write the reason');
    expect(checkBlock(true, 'no', undefined).reason).toContain('at least 5');
    expect(checkBlock(true, 'x'.repeat(201), undefined).reason).toContain('at most 200');
    expect(checkBlock(true, 'Family request on file', undefined)).toEqual({});
  });

  it('limits the letter reference to 60 characters and asks for no reason when switched off', () => {
    expect(checkBlock(true, 'Family request on file', 'y'.repeat(61)).letterRef).toContain('at most 60');
    expect(checkBlock(false, undefined, undefined)).toEqual({});
  });

  it('wants On or Off', () => {
    expect(checkBlock('yes', 'Family request on file', undefined).blocked).toBeDefined();
    expect(checkBlock(undefined, undefined, undefined).blocked).toBeDefined();
  });
});

describe('statuses and the seen state (PV4, PV5, PV7)', () => {
  it('edits only an Awaiting or Returned note (BR-30-05)', () => {
    expect(isEditable('awaiting')).toBe(true);
    expect(isEditable('returned')).toBe(true);
    expect(isEditable('sent')).toBe(false);
    expect(isEditable('withdrawn')).toBe(false);
  });

  it('shows no state on a note that is not Sent', () => {
    expect(seenStateOf({ status: 'awaiting', sources: [], recipients: 0, failed: 0 })).toBeNull();
    expect(seenStateOf({ status: 'withdrawn', sources: ['button'], recipients: 1, failed: 0 })).toBeNull();
  });

  it('is seen after a button or a reply, informed by phone after a call only', () => {
    expect(seenStateOf({ status: 'sent', sources: ['button'], recipients: 2, failed: 0 })).toBe('seen');
    expect(seenStateOf({ status: 'sent', sources: ['reply'], recipients: 2, failed: 0 })).toBe('seen');
    expect(seenStateOf({ status: 'sent', sources: ['phone'], recipients: 2, failed: 0 })).toBe('phone');
    expect(seenStateOf({ status: 'sent', sources: ['phone', 'button'], recipients: 2, failed: 0 })).toBe('seen');
  });

  it('is undelivered with no recipient or only failed ones, else not seen', () => {
    expect(isUndelivered(0, 0)).toBe(true);
    expect(isUndelivered(2, 2)).toBe(true);
    expect(isUndelivered(2, 1)).toBe(false);
    expect(seenStateOf({ status: 'sent', sources: [], recipients: 0, failed: 0 })).toBe('undelivered');
    expect(seenStateOf({ status: 'sent', sources: [], recipients: 2, failed: 2 })).toBe('undelivered');
    expect(seenStateOf({ status: 'sent', sources: [], recipients: 2, failed: 1 })).toBe('not_seen');
  });

  it('puts a phone record before undelivered', () => {
    expect(seenStateOf({ status: 'sent', sources: ['phone'], recipients: 0, failed: 0 })).toBe('phone');
  });

  it('counts school days after the day sent up to today', () => {
    const days = ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16'];
    expect(schoolDaysAfter('2026-10-12', '2026-10-14', days)).toBe(2);
    expect(schoolDaysAfter('2026-10-12', '2026-10-12', days)).toBe(0);
    expect(schoolDaysAfter('2026-10-14', '2026-10-16', days)).toBe(2);
    // a holiday between is not a school day: only the listed days count
    expect(schoolDaysAfter('2026-10-12', '2026-10-16', ['2026-10-12', '2026-10-16'])).toBe(1);
  });

  it('is on the Not seen list from the rule days on, and only when not seen', () => {
    expect(isNotSeenLong('not_seen', 2, 2)).toBe(true);
    expect(isNotSeenLong('not_seen', 1, 2)).toBe(false);
    expect(isNotSeenLong('seen', 5, 2)).toBe(false);
    expect(isNotSeenLong('phone', 5, 2)).toBe(false);
    expect(isNotSeenLong('undelivered', 5, 2)).toBe(false);
    expect(isNotSeenLong('not_seen', null, 2)).toBe(false);
  });

  it('gives the acknowledged percent as a whole number, never 100 before all', () => {
    expect(acknowledgedPercent(2, 3)).toBe(66);
    expect(acknowledgedPercent(299, 300)).toBe(99);
    expect(acknowledgedPercent(3, 3)).toBe(100);
    expect(acknowledgedPercent(0, 0)).toBeNull();
  });

  it('leaves a guardian 20 replies a note a day', () => {
    expect(REPLIES_PER_DAY).toBe(20);
    expect(repliesLeft(0)).toBe(20);
    expect(repliesLeft(19)).toBe(1);
    expect(repliesLeft(20)).toBe(0);
    expect(repliesLeft(25)).toBe(0);
  });
});

describe('behaviour points (BL1)', () => {
  it('gives +1 for a Sent Appreciation, -1 for a Sent Behaviour, 0 for the rest', () => {
    expect(behaviourPointOf('appreciation', 'sent')).toBe(1);
    expect(behaviourPointOf('behaviour', 'sent')).toBe(-1);
    expect(behaviourPointOf('academic', 'sent')).toBe(0);
    expect(behaviourPointOf('health', 'sent')).toBe(0);
    expect(behaviourPointOf('general', 'sent')).toBe(0);
  });

  it('gives nothing for a note that is not Sent, so a withdrawal takes the point away', () => {
    for (const status of ['awaiting', 'returned', 'withdrawn'] as const) {
      expect(behaviourPointOf('appreciation', status)).toBe(0);
      expect(behaviourPointOf('behaviour', status)).toBe(0);
    }
  });

  it('adds the points of a list', () => {
    expect(
      behaviourPoints([
        { category: 'appreciation', status: 'sent' },
        { category: 'appreciation', status: 'sent' },
        { category: 'behaviour', status: 'sent' },
        { category: 'behaviour', status: 'withdrawn' },
        { category: 'academic', status: 'sent' },
      ]),
    ).toBe(1);
    expect(behaviourPoints([])).toBe(0);
  });
});

describe('messages to the guardians (PV3, BR-30-04)', () => {
  it('never carries the note text or the category', () => {
    const msgs = [NOTE_TEXTS.newNote('Aarav'), NOTE_TEXTS.reminder('Aarav'), NOTE_TEXTS.repliedParent('Aarav'), NOTE_TEXTS.withdrawn('12 Oct')];
    for (const m of msgs) {
      for (const word of ['Behaviour', 'behaviour', 'Health', 'Academic', 'Appreciation']) expect(m).not.toContain(word);
    }
    expect(NOTE_TEXTS.newNote('Aarav')).toContain('Aarav');
    expect(NOTE_TEXTS.newNote('Aarav')).toContain('open the app');
  });

  it('names the child by first name only', () => {
    expect(NOTE_TEXTS.newNote('Aarav')).not.toContain('Sharma');
  });

  it('tells the approver the category label, not the text', () => {
    expect(NOTE_TEXTS.approver('Behaviour')).toContain('Behaviour');
  });

  it('words the approver and the banner', () => {
    expect(APPROVER_WORDS.leader).toBe('the coordinator');
    expect(APPROVER_WORDS.trustee).toBe('a Trustee');
    expect(APPROVAL_BANNER('the coordinator')).toBe('Behaviour notes go to the coordinator for a check before the parent sees them.');
    expect(checkMessage('vice_principal')).toBe('Sent to the Vice Principal for a check');
  });

  it('says how many parents got a note', () => {
    expect(sentMessage(1)).toBe('Sent to the parents of 1 student');
    expect(sentMessage(3)).toBe('Sent to the parents of 3 students');
  });

  it('writes a short day', () => {
    expect(shortDayOf('2026-10-12')).toBe('12 Oct');
    expect(shortDayOf('2026-01-03')).toBe('3 Jan');
  });
});

describe('approvals action student_note (NT5)', () => {
  it('is a live action with a fixed route by days, like a circular', () => {
    const a = ACTION_TYPES.find((t) => t.key === 'student_note');
    expect(a).toBeDefined();
    expect(a?.label).toBe('Note to parents');
    expect(a?.unit).toBe('days');
    expect(a?.fixedRoute).toBe(true);
    expect(a?.live).toBe(true);
  });

  it('is a people action, so the request goes to named people', () => {
    expect(isPeopleAction('student_note')).toBe(true);
  });

  it('has a default matrix row that routes by reporting head first, with no OTP', () => {
    const row = DEFAULT_MATRIX.find((r) => r.action === 'student_note');
    expect(row?.otpAbove).toBe(0);
    expect(row?.bands[0]?.steps).toEqual(['reporting_head']);
  });

  it('takes a return reason of 5 to 300 characters, like a circular', () => {
    expect(SHORT_REASON_ACTIONS).toContain('student_note');
    const limits = noteLimitsOf('student_note');
    expect(limits.min).toBe(5);
    expect(limits.max).toBe(300);
  });
});
