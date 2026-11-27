import { describe, expect, it } from 'vitest';
import {
  ageOn,
  canReinstate,
  createsLoop,
  DEPARTMENT_TEMPLATE,
  DESIGNATION_TEMPLATE,
  documentStatus,
  employmentFromText,
  fileOk,
  maskAadhaar,
  maskPan,
  nextEmployeeCode,
  noticeEnded,
  reinstateUntil,
  reportsToJunior,
  roleKeyFor,
} from './staff';

describe('the template', () => {
  it('has 14 departments and 67 designations with unique names', () => {
    expect(DEPARTMENT_TEMPLATE).toHaveLength(14);
    expect(DESIGNATION_TEMPLATE).toHaveLength(67);
    expect(new Set(DESIGNATION_TEMPLATE.map((d) => d.name)).size).toBe(67);
  });

  it('puts every designation in a department and every reports-to on a designation, with only the Principal at the top', () => {
    const departments = new Set(DEPARTMENT_TEMPLATE.map((d) => d.key));
    const names = new Set(DESIGNATION_TEMPLATE.map((d) => d.name));
    for (const d of DESIGNATION_TEMPLATE) {
      expect(departments.has(d.department)).toBe(true);
      if (d.reportsTo) expect(names.has(d.reportsTo)).toBe(true);
    }
    expect(DESIGNATION_TEMPLATE.filter((d) => d.reportsTo === null).map((d) => d.name)).toEqual(['Principal']);
  });

  it('has no loops and no designation reporting to a more junior level', () => {
    const nodes = DESIGNATION_TEMPLATE.map((d) => ({ id: d.name, level: d.level, reportsToId: d.reportsTo }));
    for (const n of nodes) {
      expect(createsLoop(nodes, n.id, n.reportsToId)).toBe(false);
      expect(reportsToJunior(n.level, nodes.find((x) => x.id === n.reportsToId))).toBe(false);
    }
  });

  it('asks for police verification of drivers, attendants and teachers but not of clerks', () => {
    const police = (name: string) => DESIGNATION_TEMPLATE.find((d) => d.name === name)?.police;
    expect(police('Driver')).toBe(true);
    expect(police('PRT Teacher')).toBe(true);
    expect(police('Office Clerk')).toBe(false);
  });
});

describe('reporting lines', () => {
  const nodes = [
    { id: 'a', level: 1, reportsToId: null },
    { id: 'b', level: 2, reportsToId: 'a' },
    { id: 'c', level: 3, reportsToId: 'b' },
  ];
  it('finds a loop, including a designation reporting to itself', () => {
    expect(createsLoop(nodes, 'a', 'c')).toBe(true);
    expect(createsLoop(nodes, 'b', 'b')).toBe(true);
    expect(createsLoop(nodes, 'c', 'a')).toBe(false);
  });
  it('only warns about reporting to a more junior level', () => {
    expect(reportsToJunior(2, { level: 3 })).toBe(true);
    expect(reportsToJunior(3, { level: 2 })).toBe(false);
    expect(reportsToJunior(3, undefined)).toBe(false);
  });
});

describe('staff rules', () => {
  it('gives the next code after the highest used, whatever the old format, and never reuses one', () => {
    expect(nextEmployeeCode('BOP', ['BOP-0001', 'BOP-0064', 'SAT-0099'])).toBe('BOP-0065');
    expect(nextEmployeeCode('BOP', ['BOP-E012'])).toBe('BOP-0013');
    expect(nextEmployeeCode('NEW', [])).toBe('NEW-0001');
  });

  it('counts whole years of age on a day', () => {
    expect(ageOn('2008-10-17', '2026-10-17')).toBe(18);
    expect(ageOn('2008-10-18', '2026-10-17')).toBe(17);
  });

  it('allows a reinstate for 7 days, and puts a person on notice until the day after the last working day', () => {
    expect(reinstateUntil('2026-10-10')).toBe('2026-10-17');
    expect(canReinstate('2026-10-10', '2026-10-17')).toBe(true);
    expect(canReinstate('2026-10-10', '2026-10-18')).toBe(false);
    expect(canReinstate(undefined, '2026-10-18')).toBe(false);
    expect(noticeEnded('2026-10-16', '2026-10-17')).toBe(true);
    expect(noticeEnded('2026-10-17', '2026-10-17')).toBe(false);
  });

  it('masks PAN and Aadhaar', () => {
    expect(maskPan('ABCDE1234F')).toBe('ABXXXXX34F');
    expect(maskAadhaar('4821')).toBe('XXXX XXXX 4821');
  });

  it('maps access roles to workspace roles; leadership starts as plain staff until flow 4 gives the role', () => {
    expect(roleKeyFor('none', 'Peon')).toBeNull();
    expect(roleKeyFor('leadership', 'Vice Principal')).toBe('staff');
    expect(roleKeyFor('front_desk', 'Receptionist')).toBe('receptionist');
    expect(roleKeyFor('front_desk', 'Admission Counsellor')).toBe('counsellor');
    expect(roleKeyFor('driver_app', 'Driver')).toBe('driver');
    expect(roleKeyFor('office_admin', 'Administrative Officer')).toBe('administrative_officer');
  });

  it('reads employment types from a sheet', () => {
    expect(employmentFromText('Part-time')).toBe('part_time');
    expect(employmentFromText(' permanent ')).toBe('permanent');
    expect(employmentFromText('boss')).toBeNull();
  });
});

describe('documents', () => {
  it('is OK, Expiring in the last 30 days and Expired after the end date', () => {
    expect(documentStatus(undefined, '2026-10-17')).toBe('ok');
    expect(documentStatus('2027-01-01', '2026-10-17')).toBe('ok');
    expect(documentStatus('2026-11-10', '2026-10-17')).toBe('expiring');
    expect(documentStatus('2026-10-16', '2026-10-17')).toBe('expired');
  });
  it('accepts PDF, JPG and PNG up to 5 MB', () => {
    expect(fileOk('police.pdf', 1000)).toBeNull();
    expect(fileOk('photo.JPG', 1000)).toBeNull();
    expect(fileOk('sheet.xlsx', 1000)).not.toBeNull();
    expect(fileOk('big.pdf', 6 * 1024 * 1024)).not.toBeNull();
  });
});
