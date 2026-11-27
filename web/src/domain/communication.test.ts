import { describe, expect, it } from 'vitest';
import {
  checkAttachments,
  checkReason,
  checkRules,
  checkText,
  circularNumber,
  classesText,
  creditWarning,
  DEFAULT_RULES,
  deliverySummary,
  estimateCredits,
  inQuietHours,
  meanPercent,
  planSteps,
  quietEndAfter,
  readPercent,
  reminderBlock,
  reminderOutcome,
  smsOutcome,
  TEXTS,
  timeText,
  whatsappOutcome,
} from './communication';

const at = (hhmm: string, date = '2026-10-20'): number => Date.parse(`${date}T${hhmm}:00+05:30`);
const MIN = 60_000;
const HOUR = 3_600_000;

const base = { channels: ['app', 'whatsapp'] as const, staff: false, urgent: false, emergency: false, waitMinutes: 30, quietFrom: '21:00', quietTo: '07:00' };

describe('quiet hours', () => {
  it('counts 21:00 as inside and 07:00 as outside when they cross midnight', () => {
    const m = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
    expect(inQuietHours(m('20:59'), '21:00', '07:00')).toBe(false);
    expect(inQuietHours(m('21:00'), '21:00', '07:00')).toBe(true);
    expect(inQuietHours(m('00:00'), '21:00', '07:00')).toBe(true);
    expect(inQuietHours(m('06:59'), '21:00', '07:00')).toBe(true);
    expect(inQuietHours(m('07:00'), '21:00', '07:00')).toBe(false);
  });

  it('works for quiet hours inside one day and never for equal times', () => {
    const m = (hhmm: string): number => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
    expect(inQuietHours(m('13:00'), '13:00', '15:00')).toBe(true);
    expect(inQuietHours(m('14:59'), '13:00', '15:00')).toBe(true);
    expect(inQuietHours(m('15:00'), '13:00', '15:00')).toBe(false);
    expect(inQuietHours(m('10:00'), '13:00', '15:00')).toBe(false);
    expect(inQuietHours(m('10:00'), '10:00', '10:00')).toBe(false);
  });

  it('finds the end of quiet hours on the same day or the next', () => {
    expect(quietEndAfter(at('22:00'), '21:00', '07:00')).toBe(at('07:00', '2026-10-21'));
    expect(quietEndAfter(at('03:00'), '21:00', '07:00')).toBe(at('07:00'));
    expect(quietEndAfter(at('21:00'), '21:00', '07:00')).toBe(at('07:00', '2026-10-21'));
    expect(quietEndAfter(at('12:00'), '21:00', '07:00')).toBeNull();
    expect(quietEndAfter(at('13:30'), '13:00', '15:00')).toBe(at('15:00'));
    expect(timeText(at('07:05'))).toBe('07:05');
  });
});

describe('delivery steps', () => {
  it('sends the app at once and WhatsApp after the wait', () => {
    const steps = planSteps({ ...base, sentAt: at('10:00') });
    expect(steps.map((s) => s.key)).toEqual(['app', 'whatsapp']);
    expect(steps[0]).toEqual({ key: 'app', dueAt: at('10:00'), held: false });
    expect(steps[1]).toEqual({ key: 'whatsapp', dueAt: at('10:30'), held: false });
  });

  it('holds WhatsApp until the quiet end when it is sent at night', () => {
    const night = planSteps({ ...base, sentAt: at('22:00') });
    expect(night[1]).toEqual({ key: 'whatsapp', dueAt: at('07:00', '2026-10-21'), held: true });
    // the last minute before quiet hours: sent plus 30 minutes falls inside them
    const late = planSteps({ ...base, sentAt: at('20:59') });
    expect(late[1]?.dueAt).toBe(at('07:00', '2026-10-21'));
    expect(late[1]?.held).toBe(true);
    // 08:00 plus the wait is well after the quiet end
    expect(planSteps({ ...base, sentAt: at('07:00') })[1]).toEqual({ key: 'whatsapp', dueAt: at('07:30'), held: false });
  });

  it('has no wait for an urgent circular but still holds it in quiet hours', () => {
    expect(planSteps({ ...base, urgent: true, sentAt: at('10:00') })[1]?.dueAt).toBe(at('10:00'));
    expect(planSteps({ ...base, urgent: true, sentAt: at('23:00') })[1]).toEqual({ key: 'whatsapp', dueAt: at('07:00', '2026-10-21'), held: true });
  });

  it('sends an emergency on every channel at once, even in quiet hours', () => {
    const steps = planSteps({ ...base, channels: ['app', 'whatsapp', 'sms', 'email'], emergency: true, sentAt: at('23:00') });
    expect(steps.map((s) => [s.key, s.dueAt, s.held])).toEqual([
      ['app', at('23:00'), false],
      ['whatsapp', at('23:00'), false],
      ['sms', at('23:00'), false],
      ['email', at('23:00'), false],
    ]);
  });

  it('sends email at once, SMS alone after the wait, and a staff notice in the app only', () => {
    const steps = planSteps({ ...base, channels: ['app', 'sms', 'email'], sentAt: at('11:00') });
    expect(steps.map((s) => [s.key, s.dueAt])).toEqual([['app', at('11:00')], ['sms', at('11:30')], ['email', at('11:00')]]);
    expect(planSteps({ ...base, channels: ['app', 'whatsapp', 'sms'], staff: true, sentAt: at('11:00') }).map((s) => s.key)).toEqual(['app']);
    // with WhatsApp ticked as well, the SMS step is released with it
    const both = planSteps({ ...base, channels: ['app', 'whatsapp', 'sms'], sentAt: at('11:00') });
    expect(both.find((s) => s.key === 'sms')?.dueAt).toBe(both.find((s) => s.key === 'whatsapp')?.dueAt);
  });
});

describe('channels in the demo (R17)', () => {
  it('gives a number ending in 0 no WhatsApp and a number ending in 9 nothing', () => {
    expect(whatsappOutcome('9825070001', true)).toBe('whatsapp');
    expect(whatsappOutcome('9825070010', true)).toBe('sms');
    expect(whatsappOutcome('9825070010', false)).toBe('none');
    expect(whatsappOutcome('9825070019', true)).toBe('none');
    expect(reminderOutcome('9825070010')).toBe('sms');
    expect(reminderOutcome('9825070019')).toBe('none');
    expect(smsOutcome('9825070010')).toBe('sms');
    expect(smsOutcome('9825070019')).toBe('none');
  });
});

describe('estimate and credits', () => {
  it('counts every guardian on each ticked paid channel and nothing for app or email', () => {
    expect(estimateCredits(598, ['app', 'whatsapp', 'sms'])).toBe(1196);
    expect(estimateCredits(598, ['app', 'whatsapp'])).toBe(598);
    expect(estimateCredits(598, ['app', 'email'])).toBe(0);
    expect(estimateCredits(0, ['whatsapp', 'sms'])).toBe(0);
  });

  it('warns only when the balance is lower than the estimate', () => {
    expect(creditWarning(1196, 300)).toBe('Your balance is 300. WhatsApp and SMS may stop. The app notification is still sent.');
    expect(creditWarning(300, 300)).toBeNull();
    expect(creditWarning(0, 0)).toBeNull();
    expect(creditWarning(10, 0)).toBe('No message credits are left. Only the app notification is sent.');
  });
});

describe('read figures', () => {
  it('cuts the percent down to a whole number and shows nothing for an empty audience', () => {
    expect(readPercent(318, 412)).toBe(77);
    expect(readPercent(1, 3)).toBe(33);
    expect(readPercent(2, 3)).toBe(66);
    expect(readPercent(412, 412)).toBe(100);
    expect(readPercent(0, 0)).toBeNull();
    expect(deliverySummary(318, 412)).toBe('318 of 412 read (77%)');
    expect(deliverySummary(0, 0)).toBe('Nobody is in this audience');
    expect(meanPercent([77, 50, 33])).toBe(53);
    expect(meanPercent([])).toBeNull();
  });

  it('numbers circulars per school and year', () => {
    expect(circularNumber('2026-04-01', 4)).toBe('CIR/26/0004');
    expect(circularNumber('2026-04-01', 1234)).toBe('CIR/26/1234');
  });
});

describe('reminders', () => {
  const now = at('15:00');
  it('allows the first reminder and refuses past the limit', () => {
    expect(reminderBlock({ sent: 0, max: 2, lastAt: null, gapHours: 24, now })).toBeNull();
    expect(reminderBlock({ sent: 2, max: 2, lastAt: now - 48 * HOUR, gapHours: 24, now })).toEqual({ code: 'REMINDER_LIMIT', message: 'Sent 2 of 2 reminders.' });
  });

  it('refuses a reminder inside the gap and says when the next can go', () => {
    const b = reminderBlock({ sent: 1, max: 2, lastAt: now - 3 * HOUR, gapHours: 6, now });
    expect(b?.code).toBe('REMINDER_TOO_SOON');
    expect(b?.nextAt).toBe(now + 3 * HOUR);
    expect(b?.message).toBe('Reminder sent 3 hours ago. Next at 18:00.');
    expect(reminderBlock({ sent: 1, max: 2, lastAt: now - 10 * MIN, gapHours: 24, now })?.message).toBe('Reminder sent less than an hour ago. Next at 14:50 on 21 Oct.');
    expect(reminderBlock({ sent: 1, max: 2, lastAt: now - 24 * HOUR, gapHours: 24, now })).toBeNull();
  });
});

describe('input checks', () => {
  it('requires a title and a message and cuts nothing silently', () => {
    expect(checkText('  ', 'Hello')).toEqual({ title: 'Write a title' });
    expect(checkText('Trip', '   ')).toEqual({ body: 'Write a message' });
    expect(checkText('a'.repeat(120), 'b'.repeat(4000))).toEqual({});
    expect(checkText('a'.repeat(121), 'b'.repeat(4001))).toEqual({ title: 'Use at most 120 characters.', body: 'Use at most 4000 characters.' });
  });

  it('checks the number, type and size of attachments', () => {
    const f = (name: string, size = 1000) => ({ name, size, type: '' });
    expect(checkAttachments([f('a.pdf'), f('b.JPG'), f('c.docx'), f('d.xlsx'), f('e.png')], 5, 10)).toBeNull();
    expect(checkAttachments([f('a.pdf'), f('a.pdf'), f('c.pdf'), f('d.pdf'), f('e.pdf'), f('f.pdf')], 5, 10)).toEqual({ code: 'ATTACHMENT_LIMIT', message: 'Attach up to 5 files.' });
    expect(checkAttachments([f('virus.exe')], 5, 10)?.message).toBe('Only PDF, JPG, PNG, DOCX or XLSX files are allowed.');
    expect(checkAttachments([f('noextension')], 5, 10)?.code).toBe('FILE_INVALID');
    expect(checkAttachments([f('big.pdf', 10 * 1024 * 1024)], 5, 10)).toBeNull();
    expect(checkAttachments([f('big.pdf', 10 * 1024 * 1024 + 1)], 5, 10)?.message).toBe('This file is too large. The limit is 10 MB.');
  });

  it('wants a reason of 5 to 300 characters', () => {
    expect(checkReason('')).toBe('Write a reason.');
    expect(checkReason('abcd')).toBe('Write at least 5 characters.');
    expect(checkReason('abcde')).toBeNull();
    expect(checkReason('x'.repeat(300))).toBeNull();
    expect(checkReason('x'.repeat(301))).toBe('Use at most 300 characters.');
  });
});

describe('rules', () => {
  it('accepts the defaults and names the field of each mistake', () => {
    expect(checkRules(DEFAULT_RULES)).toEqual({});
    expect(checkRules({ ...DEFAULT_RULES, quietTo: '21:00' }).quietTo).toBe('Quiet hours need two different times.');
    expect(checkRules({ ...DEFAULT_RULES, quietFrom: '25:00' }).quietFrom).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, waitMinutes: 4 }).waitMinutes).toBe('Enter a whole number from 5 to 240.');
    expect(checkRules({ ...DEFAULT_RULES, waitMinutes: 240 })).toEqual({});
    expect(checkRules({ ...DEFAULT_RULES, maxReminders: 6 }).maxReminders).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, reminderGapHours: 0 }).reminderGapHours).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, maxFileMb: 11 }).maxFileMb).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, studentFromClass: 13 }).studentFromClass).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, emergencyRoles: ['principal', 'coordinator'] as never }).emergencyRoles).toBeTruthy();
    expect(checkRules({ ...DEFAULT_RULES, wholeSchoolRoles: ['teacher'] as never }).wholeSchoolRoles).toBeTruthy();
  });
});

describe('texts', () => {
  it('never puts the title in an SMS', () => {
    const sms = TEXTS.sms('Demo School Bopal', 'campusly.example/c/abc');
    expect(sms).toBe('Demo School Bopal: new circular. Read it here: campusly.example/c/abc');
    expect(TEXTS.reminderSms('Demo School Bopal', 'x')).not.toContain('PTM');
    expect(TEXTS.whatsapp('Demo School Bopal', 'PTM on Saturday', 'l')).toContain('PTM on Saturday');
  });

  it('writes the audience in plain words', () => {
    expect(classesText(['Class 6', 'Class 7', 'Class 8'])).toBe('Classes 6, 7 and 8');
    expect(classesText(['Class 7'])).toBe('Class 7');
    expect(classesText(['7-B', '7-C'])).toBe('7-B and 7-C');
  });
});
