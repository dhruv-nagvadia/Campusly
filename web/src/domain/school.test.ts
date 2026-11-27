import { describe, expect, it } from 'vitest';
import {
  admissionFormatProblem,
  admissionNumber,
  availableScopes,
  checkRanges,
  customScopeOk,
  defaultStartMonth,
  packSummary,
  receiptNumber,
  type ClassRange,
} from './school';
import { schoolBasicsSchema, schoolIdentifiersSchema, schoolTimingsSchema } from '@/lib/validation';

const cbse: ClassRange = { from: 'nursery', to: '10', board: 'CBSE', medium: 'English' };
const gseb: ClassRange = { from: '1', to: '10', board: 'GSEB', medium: 'Gujarati' };

describe('checkRanges', () => {
  it('asks for at least one row', () => {
    expect(checkRanges([]).general).toBe('Add at least one class range');
  });
  it('accepts CBSE and GSEB on one campus', () => {
    const r = checkRanges([cbse, gseb]);
    expect(r.general).toBeNull();
    expect(r.rows.every((m) => !m)).toBe(true);
  });
  it('rejects From after To', () => {
    expect(checkRanges([{ ...cbse, from: '8', to: '3' }]).rows[0]).toBe("'From' must not be after 'To'");
  });
  it('limits pre-primary rows to Nursery to Sr KG', () => {
    expect(checkRanges([{ from: 'nursery', to: '2', board: 'NONE', medium: 'English' }]).rows[0]).toBe('Pre-primary rows can only cover Nursery to Sr KG');
  });
  it('flags a class in two rows of the same board and medium', () => {
    const r = checkRanges([cbse, { ...cbse, from: '6', to: '8' }]);
    expect(r.general).toBeNull();
    expect(r.rows[1]).toBe('Classes 6 to 8 are in two CBSE English rows.');
  });
});

describe('defaultStartMonth', () => {
  it('is April for CBSE, June for GSEB only', () => {
    expect(defaultStartMonth([cbse, gseb])).toBe(4);
    expect(defaultStartMonth([gseb])).toBe(6);
  });
});

describe('number series', () => {
  it('builds admission numbers from a format', () => {
    expect(admissionNumber('BOP/{YYYY}/0001', 2026)).toBe('BOP/2026/0001');
    expect(admissionNumber('BOP/{YY}/0001', 2026, 411)).toBe('BOP/26/0412');
  });
  it('needs a running number at the end', () => {
    expect(admissionFormatProblem('BOP/{YYYY}/')).not.toBeNull();
    expect(admissionFormatProblem('BOP/{YYYY}/0001')).toBeNull();
  });
  it('builds receipt numbers', () => {
    expect(receiptNumber('sch-bop', 7)).toBe('SCH-BOP/0007');
  });
});

describe('leadership scopes', () => {
  it('offers only scopes the school teaches', () => {
    const kinds = availableScopes([gseb]).map((s) => s.kind);
    expect(kinds).toContain('whole');
    expect(kinds).toContain('primary');
    expect(kinds).not.toContain('pre_primary');
  });
  it('checks a custom range', () => {
    expect(customScopeOk({ kind: 'custom', from: '3', to: '5' }, [gseb])).toBe(true);
    expect(customScopeOk({ kind: 'custom', from: '5', to: '3' }, [gseb])).toBe(false);
  });
});

describe('packSummary', () => {
  it('loads fourteen departments and switches Hostel off for a day school', () => {
    const p = packSummary([cbse], 'day');
    expect(p.departments).toHaveLength(14);
    expect(p.departments.find((d) => d.name === 'Hostel')?.on).toBe(false);
    expect(packSummary([cbse], 'residential').departments.find((d) => d.name === 'Hostel')?.on).toBe(true);
  });
  it('marks a pre-school as activity based', () => {
    expect(packSummary([{ from: 'nursery', to: 'sr_kg', board: 'NONE', medium: 'English' }], 'day').activityOnly).toBe(true);
    expect(packSummary([cbse], 'day').activityOnly).toBe(false);
  });
});

describe('school schemas', () => {
  const basics = { name: 'Demo School Bopal', code: 'bop', city: 'Ahmedabad', address: '', district: '', state: '', pin: '', phone: '', email: '', logoName: '' };
  it('uppercases the code and accepts empty optional fields', () => {
    const r = schoolBasicsSchema.safeParse(basics);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.code).toBe('BOP');
  });
  it('rejects a short code of one letter and a bad PIN', () => {
    expect(schoolBasicsSchema.safeParse({ ...basics, code: 'B' }).success).toBe(false);
    expect(schoolBasicsSchema.safeParse({ ...basics, pin: '12' }).success).toBe(false);
  });
  it('needs 11 digits for UDISE when given', () => {
    const ids = { udise: '', affiliationNo: '', schoolCode: '', recognitionNo: '', recognitionDate: '' };
    expect(schoolIdentifiersSchema.safeParse(ids).success).toBe(true);
    expect(schoolIdentifiersSchema.safeParse({ ...ids, udise: '123' }).success).toBe(false);
    expect(schoolIdentifiersSchema.safeParse({ ...ids, udise: '24010100101' }).success).toBe(true);
  });
  it('needs the end time after the start time and one working day', () => {
    expect(schoolTimingsSchema.safeParse({ workingDays: ['Mon'], startTime: '08:00', endTime: '07:00' }).success).toBe(false);
    expect(schoolTimingsSchema.safeParse({ workingDays: [], startTime: '07:00', endTime: '13:00' }).success).toBe(false);
    expect(schoolTimingsSchema.safeParse({ workingDays: ['Mon'], startTime: '07:00', endTime: '13:00' }).success).toBe(true);
  });
});
