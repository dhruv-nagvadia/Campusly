import { describe, expect, it } from 'vitest';
import {
  addDays,
  changeNote,
  checkCloseOn,
  checkOptions,
  checkReceivedOn,
  checkScan,
  closeMessage,
  closeMoment,
  consentGroupOf,
  csvLine,
  dateText,
  dateTimeText,
  effectiveCloseDay,
  formClosedAt,
  formWhatsappText,
  guardianLabel,
  isFormClosed,
  paperUntil,
  pickOption,
  pollPercent,
  respondedText,
} from './communicationForms';

const at = (iso: string): number => Date.parse(iso);

describe('closing (R27, R28)', () => {
  const form = { closesOn: '2026-10-14', closedAt: null };

  it('takes answers until 23:59:58 of the closing date and refuses from 23:59:59', () => {
    expect(isFormClosed(form, at('2026-10-14T23:58:00+05:30'))).toBe(false);
    expect(isFormClosed(form, at('2026-10-14T23:59:58+05:30'))).toBe(false);
    expect(isFormClosed(form, at('2026-10-14T23:59:59+05:30'))).toBe(true);
    expect(isFormClosed(form, at('2026-10-15T00:00:00+05:30'))).toBe(true);
  });

  it('closes at the end of its date, or at the moment someone closed it early', () => {
    expect(formClosedAt(form, at('2026-10-10T10:00:00+05:30'))).toBeNull();
    expect(formClosedAt(form, at('2026-10-16T10:00:00+05:30'))).toBe(closeMoment('2026-10-14'));
    const early = { closesOn: '2026-10-14', closedAt: at('2026-10-11T09:00:00+05:30') };
    expect(formClosedAt(early, at('2026-10-11T09:01:00+05:30'))).toBe(early.closedAt);
    expect(isFormClosed(early, at('2026-10-11T09:01:00+05:30'))).toBe(true);
  });

  it('gives the office 7 days after the day it really closed for a paper slip', () => {
    expect(paperUntil(form)).toBe('2026-10-21');
    const early = { closesOn: '2026-10-14', closedAt: at('2026-10-11T09:00:00+05:30') };
    expect(effectiveCloseDay(early)).toBe('2026-10-11');
    expect(paperUntil(early)).toBe('2026-10-18');
    // closed on its own date: the date stands
    expect(effectiveCloseDay({ closesOn: '2026-10-14', closedAt: closeMoment('2026-10-14') })).toBe('2026-10-14');
  });
});

describe('poll options (R3)', () => {
  it('needs two options and drops blanks', () => {
    expect(checkOptions(['Yes']).error).toBe('Give at least two options');
    expect(checkOptions(['Yes', '  ', '']).error).toBe('Give at least two options');
    expect(checkOptions(undefined).error).toBe('Give at least two options');
    expect(checkOptions([' Yes ', 'No']).options).toEqual(['Yes', 'No']);
    expect(checkOptions(['Yes', 'No']).error).toBeNull();
  });

  it('allows 8 options and 60 characters, not more', () => {
    const eight = Array.from({ length: 8 }, (_, i) => `Option ${i}`);
    expect(checkOptions(eight).error).toBeNull();
    expect(checkOptions([...eight, 'Option 9']).error).toBe('Use at most 8 options');
    expect(checkOptions(['a'.repeat(60), 'b']).error).toBeNull();
    expect(checkOptions(['a'.repeat(61), 'b']).error).toBe('An option can have at most 60 characters');
  });

  it('refuses two options that differ only by case or spaces', () => {
    expect(checkOptions(['Yes', ' yes ']).error).toBe('Each option must be different');
    expect(checkOptions(['Yes', 'No', 'YES']).error).toBe('Each option must be different');
  });

  it('matches a picked option ignoring case and spaces and returns the written text', () => {
    expect(pickOption(['Saturday', 'Sunday'], ' sunday ')).toBe('Sunday');
    expect(pickOption(['Saturday', 'Sunday'], 'Monday')).toBeNull();
    expect(pickOption(['Saturday', 'Sunday'], 5)).toBeNull();
  });
});

describe('closing date (R3)', () => {
  const check = (v: unknown) => checkCloseOn(v, '2026-10-20', '2026-04-01', '2027-03-31');
  it('is required, today or later, inside the academic year', () => {
    expect(check(undefined)).toBe('Pick a closing date');
    expect(check('')).toBe('Pick a closing date');
    expect(check('2026-13-40')).toBe('Pick a closing date');
    expect(check('2026-10-19')).toBe('The closing date cannot be in the past');
    expect(check('2026-10-20')).toBeNull();
    expect(check('2027-03-31')).toBeNull();
    expect(check('2027-04-01')).toBe('The closing date must be inside this academic year');
  });
});

describe('figures', () => {
  it('cuts the poll percent down and shows 0 when nobody answered', () => {
    expect(pollPercent(1, 3)).toBe(33);
    expect(pollPercent(2, 3)).toBe(66);
    expect(pollPercent(0, 0)).toBe(0);
    expect(pollPercent(5, 0)).toBe(0);
  });

  it('writes the responded line for a poll and a consent form', () => {
    expect(respondedText('poll', 260, 412)).toBe('260 of 412 families responded');
    expect(respondedText('poll', 1, 1)).toBe('1 of 1 family responded');
    expect(respondedText('consent', 38, 41)).toBe('38 of 41 children answered');
    expect(respondedText('consent', 0, 1)).toBe('0 of 1 child answered');
  });

  it('puts a child with no answer in its own group', () => {
    expect(consentGroupOf('consent')).toBe('consent');
    expect(consentGroupOf('no_consent')).toBe('no_consent');
    expect(consentGroupOf(null)).toBe('no_answer');
  });
});

describe('paper slip (a14b)', () => {
  it('needs a file name of PDF, JPG or PNG', () => {
    expect(checkScan('')?.code).toBe('VALIDATION_ERROR');
    expect(checkScan('   ')?.code).toBe('VALIDATION_ERROR');
    expect(checkScan('slip.docx')).toEqual({ code: 'FILE_INVALID', message: 'Only PDF, JPG or PNG files are allowed.' });
    expect(checkScan('slip')?.code).toBe('FILE_INVALID');
    expect(checkScan('Slip.PDF')).toBeNull();
    expect(checkScan('slip.jpeg')).toBeNull();
    expect(checkScan(`${'a'.repeat(120)}.png`)?.code).toBe('VALIDATION_ERROR');
  });

  it('keeps the slip date between the sending day and today', () => {
    expect(checkReceivedOn('', '2026-10-10', '2026-10-20')).toBe('Pick the date written on the slip');
    expect(checkReceivedOn('2026-10-09', '2026-10-10', '2026-10-20')).toBe('The slip date cannot be before the form was sent');
    expect(checkReceivedOn('2026-10-21', '2026-10-10', '2026-10-20')).toBe('The slip date cannot be in the future');
    expect(checkReceivedOn('2026-10-10', '2026-10-10', '2026-10-20')).toBeNull();
    expect(checkReceivedOn('2026-10-20', '2026-10-10', '2026-10-20')).toBeNull();
  });
});

describe('texts and files', () => {
  it('writes the dates the way the screens show them', () => {
    expect(dateText('2026-10-14')).toBe('14 Oct 2026');
    expect(dateTimeText(at('2026-10-14T18:42:00+05:30'))).toBe('14 Oct 2026, 18:42');
    expect(addDays('2026-10-30', 3)).toBe('2026-11-02');
    expect(changeNote('2026-10-14')).toBe('You can change your answer until 14 Oct 2026.');
  });

  it('uses the section 7 WhatsApp texts and never puts a child name in them', () => {
    expect(formWhatsappText('consent', 'Annual Day participation', '2026-10-27')).toBe('Consent needed: Annual Day participation. Please answer in the app by 27 Oct 2026.');
    expect(formWhatsappText('poll', 'PTM slot preference', '2026-10-27')).toBe('Your answer is needed: PTM slot preference.');
    expect(closeMessage('poll')).toBe('The poll is closed. Parents can no longer answer.');
    expect(closeMessage('consent')).toBe('The consent form is closed. Parents can no longer answer.');
    expect(guardianLabel('Nirav Sharma', 'Father')).toBe('Nirav Sharma (father)');
  });

  it('quotes CSV cells that hold a comma, a quote or a line break', () => {
    expect(csvLine(['a', 'b,c', 'd"e', 'f\ng'])).toBe('a,"b,c","d""e","f\ng"');
  });
});
