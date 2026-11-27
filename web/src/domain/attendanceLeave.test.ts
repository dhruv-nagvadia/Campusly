import { describe, expect, it } from 'vitest';
import { alertBeforeCutoff, DEFAULT_RULES, rulesProblems, withDefaultRules } from './attendance';
import {
  absentRun,
  alertChannelOf,
  dateRangeText,
  fileProblem,
  followLevelOf,
  isLongLeave,
  leaveDateProblem,
  leaveKindOf,
  leaveNumber,
  MESSAGES,
  needsDocument,
  rangesOverlap,
} from './attendanceLeave';

const rules = { explainDays: 7, leaveToday: true };
const dates = (from: string, to: string, workingDays = 1, calendarDays = 1, today = '2026-10-19') => leaveDateProblem({ from, to, today, workingDays, calendarDays, rules });

describe('leave numbers and kinds', () => {
  it('numbers a leave per year and decides the kind from the start date', () => {
    expect(leaveNumber('2026-04-01', 7)).toBe('LVR/26/0007');
    expect(leaveKindOf('2026-10-19', '2026-10-19')).toBe('advance');
    expect(leaveKindOf('2026-10-20', '2026-10-19')).toBe('advance');
    expect(leaveKindOf('2026-10-18', '2026-10-19')).toBe('after');
  });

  it('calls a leave long above the set working days and asks for a certificate for a medical leave of 3 days or more', () => {
    expect(isLongLeave(5, { longLeaveDays: 5 })).toBe(false);
    expect(isLongLeave(6, { longLeaveDays: 5 })).toBe(true);
    expect(needsDocument('medical', 3)).toBe(true);
    expect(needsDocument('medical', 2)).toBe(false);
    expect(needsDocument('family', 9)).toBe(false);
  });
});

describe('leave dates (R23, R24)', () => {
  it('accepts today and later, and an explanation up to the set days back', () => {
    expect(dates('2026-10-19', '2026-10-19')).toBeNull();
    expect(dates('2026-10-21', '2026-10-22', 2, 2)).toBeNull();
    expect(dates('2026-10-12', '2026-10-14', 3, 3)).toBeNull();
  });

  it('refuses a bad range, the past beyond the limit, a range that ends after today, too many days and no school days', () => {
    expect(dates('2026-10-21', '2026-10-20')?.field).toBe('to');
    expect(dates('x', '2026-10-20')?.field).toBe('from');
    expect(dates('2026-10-05', '2026-10-05')?.code).toBe('LEAVE_PAST');
    expect(dates('2026-10-18', '2026-10-21', 3, 4)?.code).toBe('LEAVE_PAST');
    expect(dates('2026-10-20', '2026-12-30', 50, 72)?.code).toBe('LEAVE_TOO_LONG');
    expect(dates('2026-10-24', '2026-10-25', 0, 2)?.code).toBe('LEAVE_NO_WORKING_DAY');
  });

  it('follows the switches: leave today off, explain days 0', () => {
    expect(leaveDateProblem({ from: '2026-10-19', to: '2026-10-19', today: '2026-10-19', workingDays: 1, calendarDays: 1, rules: { explainDays: 7, leaveToday: false } })?.code).toBe('LEAVE_PAST');
    expect(leaveDateProblem({ from: '2026-10-18', to: '2026-10-18', today: '2026-10-19', workingDays: 1, calendarDays: 1, rules: { explainDays: 0, leaveToday: true } })?.code).toBe('LEAVE_PAST');
  });

  it('checks overlap by date text and the file rules', () => {
    expect(rangesOverlap('2026-10-20', '2026-10-22', '2026-10-22', '2026-10-25')).toBe(true);
    expect(rangesOverlap('2026-10-20', '2026-10-21', '2026-10-22', '2026-10-25')).toBe(false);
    expect(fileProblem('note.pdf', 100)).toBeNull();
    expect(fileProblem('note.exe', 100)).toBe('Use a PDF, JPG or PNG file.');
    expect(fileProblem('scan.PNG', 6 * 1024 * 1024)).toBe('Each file can be up to 5 MB.');
    expect(dateRangeText('2026-10-20', '2026-10-20', (d) => d)).toBe('2026-10-20');
    expect(dateRangeText('2026-10-20', '2026-10-22', (d) => d)).toBe('2026-10-20 to 2026-10-22');
  });
});

describe('follow-up runs (R36, R37)', () => {
  const day = (n: number, status: 'P' | 'A' | 'L' | 'H' | 'LV') => ({ date: `2026-10-${String(20 - n).padStart(2, '0')}`, status });

  it('counts absent days in a row from the latest marked day and reports where the run began', () => {
    expect(absentRun([day(0, 'A'), day(1, 'A'), day(2, 'A'), day(3, 'P')], false)).toEqual({ length: 3, since: '2026-10-18' });
    expect(absentRun([day(0, 'P'), day(1, 'A')], false)).toEqual({ length: 0, since: null });
  });

  it('breaks the run on Late or Half day and skips Leave unless the switch is On', () => {
    expect(absentRun([day(0, 'A'), day(1, 'L'), day(2, 'A')], false).length).toBe(1);
    expect(absentRun([day(0, 'A'), day(1, 'H'), day(2, 'A')], false).length).toBe(1);
    expect(absentRun([day(0, 'A'), day(1, 'LV'), day(2, 'A')], false).length).toBe(2);
    expect(absentRun([day(0, 'A'), day(1, 'LV'), day(2, 'A')], true).length).toBe(3);
  });

  it('picks the level from the days', () => {
    const r = { followLevel2: 7, followLevel3: 30 };
    expect([followLevelOf(3, r), followLevelOf(7, r), followLevelOf(29, r), followLevelOf(30, r)]).toEqual([1, 2, 2, 3]);
  });
});

describe('alerts and messages', () => {
  it('sends a number ending in 0 as an SMS and the others on WhatsApp', () => {
    expect(alertChannelOf('9825000010')).toBe('sms');
    expect(alertChannelOf('9825000011')).toBe('whatsapp');
  });

  it('keeps the reason, medical words and teacher names out of every message (section 7)', () => {
    const all = [
      MESSAGES.absent('Aarav Sharma', '2-A', '19 Oct 2026', 'Demo School'),
      MESSAGES.corrected('Aarav Sharma', '19 Oct 2026', 'Late', 'Demo School'),
      MESSAGES.low('Aarav Sharma', '74.9', 75, 'Demo School'),
      MESSAGES.leaveApproved('Aarav', '3 Nov to 5 Nov'),
      MESSAGES.leaveRejected('Aarav', '3 Nov', 'Unit test'),
    ].join(' ');
    expect(all).not.toMatch(/fever|medical|doctor|sick/i);
    expect(MESSAGES.absent('Aarav', '2-A', '19 Oct', 'School')).toContain('marked absent today');
  });
});

describe('13c rules', () => {
  it('has the starter values and accepts them', () => {
    expect(DEFAULT_RULES).toMatchObject({ alertTime: '10:45', alertTo: 'all', followDays: 3, followLevel2: 7, followLevel3: 30, followCallDays: 2, longLeaveDays: 5, explainDays: 7, leaveToday: true, leaveCountsPresent: false, followCountsLeave: false, lateWarn: 5 });
    expect(rulesProblems(DEFAULT_RULES, '08:00', '14:00')).toEqual({});
    expect(withDefaultRules({ minPercent: 80 }).followDays).toBe(3);
  });

  it('checks the levels grow and the limits hold', () => {
    expect(rulesProblems({ ...DEFAULT_RULES, followLevel2: 3 }, '08:00', '14:00')).toHaveProperty('followLevel2');
    expect(rulesProblems({ ...DEFAULT_RULES, followLevel3: 7 }, '08:00', '14:00')).toHaveProperty('followLevel3');
    expect(rulesProblems({ ...DEFAULT_RULES, longLeaveDays: 0 }, '08:00', '14:00')).toHaveProperty('longLeaveDays');
    expect(rulesProblems({ ...DEFAULT_RULES, explainDays: 31 }, '08:00', '14:00')).toHaveProperty('explainDays');
  });

  it('asks for a confirmation when the alert goes before the cut-off', () => {
    expect(alertBeforeCutoff({ alertTime: '09:00' }, '10:30')).toBe(true);
    expect(alertBeforeCutoff({ alertTime: '10:30' }, '10:30')).toBe(false);
    expect(alertBeforeCutoff({ alertTime: '10:45' }, '10:30')).toBe(false);
  });
});
