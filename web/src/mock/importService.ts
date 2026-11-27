import type { ImportRowProblemDto, ImportSummaryDto, PhotoMatchDto, PhotoProblemDto, WithoutPhotoDto } from '@/api/dto/studentImport';
import { admissionKey, isZipJunk, photoStem } from '@/domain/placement';
import { CLASS_LABELS, type ClassKey } from '@/domain/school';
import {
  BLOOD_GROUPS,
  CATEGORIES,
  CONSENT_WORDING_VERSION,
  GUARDIAN_NAME_MAX,
  GUARDIAN_RELATIONS,
  IMPORT_FIELDS,
  IMPORT_INLINE_FIX_MAX,
  IMPORT_REQUIRED_KEYS,
  IMPORT_ROLLBACK_HOURS,
  MOTHER_TONGUES,
  NAME_MAX,
  PREVIOUS_SCHOOL_MAX,
  RELIGIONS,
  STUDENT_PHOTO_MAX_BYTES,
  STUDENT_PHOTO_ERROR,
  type ConsentPurpose,
  type StudentGender,
} from '@/domain/students';
import { id } from '@/lib/ids';
import { normalizeMobile } from '@/lib/validation';
import type { AcademicYearRecord, ClassRecord, DivisionRecord, ImportJobRecord, MockDb, SchoolRecord, StudentConsentRecord, StudentRecord } from './db';
import { HttpError } from './http';
import { joinerRoll, notifyRollReady, renumber, ruleOf } from './placementService';
import { logEvent } from './services';
import { createStudent, familyOfMobile, nextAdmissionNo, placedIn, recount } from './studentService';
import { classText, divisionLabel } from './timetableService';

/**
 * Flow 9 (import): checking the rows of a staged file, creating the students, rolling a job back, and matching photos.
 * Nothing here knows who is calling: the handlers check access. Brief: 0-requirements.md section 5.
 */

/* ---------- reading values ---------- */

const DATE_DMY = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/;
const DATE_YMD = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/;

/** 14/08/2014, 14-08-2014 and 2014-08-14 are accepted; anything that is not a real day gives null. */
export function parseImportDate(value: string): string | null {
  const v = value.trim();
  let y: number;
  let m: number;
  let d: number;
  const a = DATE_DMY.exec(v);
  const b = DATE_YMD.exec(v);
  if (a) [d, m, y] = [Number(a[1]), Number(a[2]), Number(a[3])] as [number, number, number];
  else if (b) [y, m, d] = [Number(b[1]), Number(b[2]), Number(b[3])] as [number, number, number];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function importGender(value: string): StudentGender | null {
  const v = value.trim().toLowerCase();
  if (['male', 'm', 'boy'].includes(v)) return 'male';
  if (['female', 'f', 'girl'].includes(v)) return 'female';
  if (['other', 'o', 'transgender'].includes(v)) return 'other';
  return null;
}

/** "6", "Class 6", "Std 6", "6th" and "Nursery" give a class key. */
export function importClassKey(value: string): ClassKey | null {
  let v = value.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  v = v.replace(/^(class|standard|std|grade)/, '').replace(/(?<=\d)(st|nd|rd|th)$/, '');
  if (/^\d+$/.test(v)) {
    const n = String(Number(v));
    return (Object.keys(CLASS_LABELS) as ClassKey[]).find((k) => k === n) ?? null;
  }
  return (Object.keys(CLASS_LABELS) as ClassKey[]).find((k) => !/^\d+$/.test(k) && CLASS_LABELS[k].toLowerCase().replace(/[^a-z0-9]/g, '') === v) ?? null;
}

const NAME_RE = /^[\p{L}][\p{L}\s.'-]*$/u;
const pickList = <T extends string>(list: readonly T[], value: string): T | undefined => list.find((x) => x.toLowerCase() === value.trim().toLowerCase());
const digits = (v: string): string => v.replace(/[\s-]/g, '');

/* ---------- the staged file ---------- */

export const isBlankRow = (row: readonly string[]): boolean => row.every((c) => (c ?? '').trim() === '');

/** The value of every mapped field in one row of the file. */
export function cellsOf(job: ImportJobRecord, row: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of IMPORT_FIELDS) {
    const col = job.mapping[f.key];
    if (col !== null && col !== undefined) out[f.key] = (row[col] ?? '').trim();
  }
  return out;
}

export const mappedKeys = (job: ImportJobRecord): string[] => IMPORT_FIELDS.filter((f) => job.mapping[f.key] !== null && job.mapping[f.key] !== undefined).map((f) => f.key);

export const missingRequired = (mapping: ImportJobRecord['mapping']): string[] => IMPORT_REQUIRED_KEYS.filter((k) => mapping[k] === null || mapping[k] === undefined);

/** The first guess of which column is which, from the headings. A column is used once. */
export function guessMapping(headers: readonly string[], guess: (heading: string) => string | null): Record<string, number | null> {
  const mapping: Record<string, number | null> = {};
  for (const f of IMPORT_FIELDS) mapping[f.key] = null;
  headers.forEach((h, i) => {
    const key = guess(h);
    if (key && mapping[key] === null) mapping[key] = i;
  });
  return mapping;
}

/* ---------- checking the rows ---------- */

export interface ParsedRow {
  row: number;
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: StudentGender;
  dob: string;
  cls: ClassRecord;
  division?: DivisionRecord;
  guardian: { name: string; relation: string; mobile: string };
  admissionNo?: string;
  bloodGroup?: string;
  motherTongue?: string;
  previousSchool?: string;
  address?: string;
  pin?: string;
  elective?: { groupId: string; subjectId: string };
  aadhaarLast4?: string;
  apaarId?: string;
  category?: string;
  religion?: string;
}

export interface CheckedRow {
  row: number;
  cells: Record<string, string>;
  problems: ImportRowProblemDto[];
  notice: string | null;
  parsed: ParsedRow | null;
}

export interface CheckOutcome {
  rows: CheckedRow[];
  needsConsent: boolean;
}

const SENSITIVE = IMPORT_FIELDS.filter((f) => f.sensitive).map((f) => f.key);

/** Checks every row of the staged file against the school's data. Nothing is saved. */
export function checkJob(db: MockDb, job: ImportJobRecord, today: string): CheckOutcome {
  const school = db.schools.find((s) => s.id === job.schoolId);
  const year = db.academicYears.find((y) => y.id === job.yearId);
  const rows: CheckedRow[] = [];
  if (!school || !year) return { rows, needsConsent: false };

  const classes = db.classes.filter((c) => c.yearId === year.id && c.schoolId === school.id);
  const divisions = db.divisions.filter((d) => d.yearId === year.id && d.schoolId === school.id);
  const seats = new Map(divisions.map((d) => [d.id, d.capacity - placedIn(db, d.id).length]));
  const norm = (v: string) => v.trim().toLowerCase();
  const people = new Map<string, StudentRecord>();
  for (const s of db.students) if (s.schoolId === school.id) people.set(`${norm(s.firstName)}|${norm(s.lastName)}|${s.dob}`, s);
  const taken = new Set(db.students.filter((s) => s.schoolId === school.id).map((s) => s.admissionNo.toLowerCase()));
  for (const j of db.importJobs) for (const no of j.retiredAdmissionNos ?? []) if (j.schoolId === school.id) taken.add(no.toLowerCase());
  const fileNames = new Map<string, number>();
  const fileAdmission = new Map<string, number>();
  const fileMobiles = new Map<string, number>();
  let needsConsent = false;

  job.rows.forEach((raw, index) => {
    if (isBlankRow(raw)) return;
    const row = index + 2;
    const cells = cellsOf(job, raw);
    const problems: ImportRowProblemDto[] = [];
    const bad = (field: string | null, message: string) => problems.push({ field, message });
    let notice: string | null = null;
    if (SENSITIVE.some((k) => (cells[k] ?? '') !== '')) needsConsent = true;

    // required values
    for (const f of IMPORT_FIELDS.filter((x) => x.required)) if (!(cells[f.key] ?? '')) bad(f.key, `${f.label} is required`);

    const first = cells.firstName ?? '';
    const last = cells.lastName ?? '';
    const middle = cells.middleName ?? '';
    if (first && (first.length > NAME_MAX || !NAME_RE.test(first))) bad('firstName', `First name can have letters, spaces and dots, up to ${NAME_MAX} characters`);
    if (last && (last.length > NAME_MAX || !NAME_RE.test(last))) bad('lastName', `Surname can have letters, spaces and dots, up to ${NAME_MAX} characters`);
    if (middle && (middle.length > NAME_MAX || !NAME_RE.test(middle))) bad('middleName', `Middle name can have letters, spaces and dots, up to ${NAME_MAX} characters`);

    let dob: string | null = null;
    if (cells.dob) {
      dob = parseImportDate(cells.dob);
      if (!dob) bad('dob', 'Date of birth must look like 14/08/2014 or 2014-08-14');
      else if (dob > today) bad('dob', 'Date of birth cannot be in the future');
    }
    const gender = cells.gender ? importGender(cells.gender) : null;
    if (cells.gender && !gender) bad('gender', 'Gender must be Male, Female or Other');

    let cls: ClassRecord | undefined;
    if (cells.class) {
      const key = importClassKey(cells.class);
      cls = key ? classes.find((c) => c.key === key) : undefined;
      if (!cls) bad('class', `Class ${cells.class} is not in this school`);
    }
    let division: DivisionRecord | undefined;
    if (cells.division && cls) {
      division = divisions.find((d) => d.classId === cls!.id && norm(d.name) === norm(cells.division!));
      if (!division) bad('division', `Division ${cells.division} is not in ${classText(cls)}`);
    }

    const guardianName = cells.guardianName ?? '';
    if (guardianName.length > GUARDIAN_NAME_MAX) bad('guardianName', `Guardian name can have up to ${GUARDIAN_NAME_MAX} characters`);
    let mobile = '';
    if (cells.guardianMobile) {
      mobile = normalizeMobile(cells.guardianMobile);
      if (!/^[6-9]\d{9}$/.test(mobile)) {
        bad('guardianMobile', 'Mobile must be 10 digits starting with 6, 7, 8 or 9');
        mobile = '';
      }
    }
    let relation = 'Guardian';
    if (cells.guardianRelation) {
      const r = pickList(GUARDIAN_RELATIONS, cells.guardianRelation);
      if (r) relation = r;
      else bad('guardianRelation', `Relation must be ${GUARDIAN_RELATIONS.join(', ')}`);
    }

    // admission number
    let admissionNo: string | undefined;
    if (cells.admissionNo) {
      admissionNo = cells.admissionNo;
      const key = admissionNo.toLowerCase();
      if (admissionNo.length > 30) bad('admissionNo', 'Admission number can have up to 30 characters');
      else if (taken.has(key)) bad('admissionNo', `Admission number ${admissionNo} is already used`);
      else if (fileAdmission.has(key)) bad('admissionNo', `Same admission number as row ${fileAdmission.get(key)}`);
    }

    // optional values
    let bloodGroup: string | undefined;
    if (cells.bloodGroup) {
      bloodGroup = pickList(BLOOD_GROUPS, cells.bloodGroup);
      if (!bloodGroup) bad('bloodGroup', `Blood group must be ${BLOOD_GROUPS.join(', ')}`);
    }
    let motherTongue: string | undefined;
    if (cells.motherTongue) {
      motherTongue = pickList(MOTHER_TONGUES, cells.motherTongue);
      if (!motherTongue) bad('motherTongue', 'Mother tongue is not in the list');
    }
    if (cells.previousSchool && cells.previousSchool.length > PREVIOUS_SCHOOL_MAX) bad('previousSchool', `Previous school can have up to ${PREVIOUS_SCHOOL_MAX} characters`);
    if (cells.address && cells.address.length > 200) bad('address', 'Address can have up to 200 characters');
    if (cells.pin && !/^\d{6}$/.test(cells.pin)) bad('pin', 'PIN code has 6 digits');
    let category: string | undefined;
    if (cells.category) {
      category = pickList(CATEGORIES, cells.category);
      if (!category) bad('category', `Category must be ${CATEGORIES.join(', ')}`);
    }
    let religion: string | undefined;
    if (cells.religion) {
      religion = pickList(RELIGIONS, cells.religion);
      if (!religion) bad('religion', 'Religion is not in the list');
    }
    if (cells.aadhaar && !/^\d{12}$/.test(digits(cells.aadhaar))) bad('aadhaar', 'Aadhaar has 12 digits');
    if (cells.apaar && !/^\d{12}$/.test(digits(cells.apaar))) bad('apaar', 'APAAR ID has 12 digits');

    // elective choice: the subject must be one of the class's elective groups
    let elective: ParsedRow['elective'];
    if (cells.electiveGroup && cls) {
      const groups = db.electiveGroups.filter((g) => g.yearId === year.id && g.classId === cls!.id && (!division || g.stream === (division.stream ?? '')));
      for (const g of groups) {
        const sid = g.subjectIds.find((s) => norm(db.subjects.find((x) => x.id === s)?.name ?? '') === norm(cells.electiveGroup!));
        if (sid) {
          elective = { groupId: g.id, subjectId: sid };
          break;
        }
      }
      if (!elective) bad('electiveGroup', `${cells.electiveGroup} is not an elective of ${classText(cls)}`);
    }

    // duplicates
    if (first && last && dob) {
      const key = `${norm(first)}|${norm(last)}|${dob}`;
      const same = people.get(key);
      if (same) bad('firstName', `A student with this name and date of birth is already in the school (${same.admissionNo})`);
      else if (fileNames.has(key)) bad('firstName', `Same name and date of birth as row ${fileNames.get(key)} in this file`);
    }

    // seats
    if (division && cls && problems.length === 0) {
      const left = seats.get(division.id) ?? 0;
      if (left <= 0) bad('division', `${divisionLabel(cls, division.name)} is full (${division.capacity})`);
    }

    // shared mobile: a notice, not an error
    if (mobile) {
      const family = familyOfMobile(db, school.id, mobile);
      if (family) notice = `Linked as sibling of ${family.name}`;
      else if (fileMobiles.has(mobile)) notice = `Same mobile as row ${fileMobiles.get(mobile)}: they join one family`;
    }

    if (problems.length === 0 && first && last && dob && gender && cls) {
      if (division) seats.set(division.id, (seats.get(division.id) ?? 0) - 1);
      const parsed: ParsedRow = { row, firstName: first, lastName: last, gender, dob, cls, guardian: { name: guardianName, relation, mobile } };
      if (middle) parsed.middleName = middle;
      if (division) parsed.division = division;
      if (admissionNo) parsed.admissionNo = admissionNo;
      if (bloodGroup) parsed.bloodGroup = bloodGroup;
      if (motherTongue) parsed.motherTongue = motherTongue;
      if (cells.previousSchool) parsed.previousSchool = cells.previousSchool;
      if (cells.address) parsed.address = cells.address;
      if (cells.pin) parsed.pin = cells.pin;
      if (elective) parsed.elective = elective;
      if (cells.aadhaar) parsed.aadhaarLast4 = digits(cells.aadhaar).slice(-4);
      if (cells.apaar) parsed.apaarId = digits(cells.apaar);
      if (category) parsed.category = category;
      if (religion) parsed.religion = religion;
      rows.push({ row, cells, problems, notice, parsed });
    } else {
      rows.push({ row, cells, problems, notice, parsed: null });
    }
    // remember what this row used, even when it has a problem, so a repeat is found
    if (first && last && dob) {
      const key = `${norm(first)}|${norm(last)}|${dob}`;
      if (!fileNames.has(key)) fileNames.set(key, row);
    }
    if (admissionNo && !fileAdmission.has(admissionNo.toLowerCase())) fileAdmission.set(admissionNo.toLowerCase(), row);
    if (mobile && !fileMobiles.has(mobile)) fileMobiles.set(mobile, row);
  });
  return { rows, needsConsent };
}

export function summaryOf(job: ImportJobRecord, outcome: CheckOutcome): ImportSummaryDto {
  const total = outcome.rows.length;
  const errors = outcome.rows.filter((r) => r.problems.length > 0).length;
  const notices = outcome.rows.filter((r) => r.problems.length === 0 && r.notice).length;
  const consentConfirmed = job.consentConfirmed;
  let importReason: string | null = null;
  if (total === 0) importReason = 'The file has no rows.';
  else if (errors > IMPORT_INLINE_FIX_MAX) importReason = `More than ${IMPORT_INLINE_FIX_MAX} rows have errors. Download the error file, fix it and upload again.`;
  else if (errors > 0) importReason = `${errors} ${errors === 1 ? 'row has' : 'rows have'} errors. Fix them to import.`;
  else if (outcome.needsConsent && !consentConfirmed) importReason = 'Confirm that signed consent forms are held for every row.';
  return { total, valid: total - errors, errors, notices, inlineFix: errors <= IMPORT_INLINE_FIX_MAX, needsConsent: outcome.needsConsent, consentConfirmed, canImport: importReason === null, importReason };
}

const csvCell = (value: string): string => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

/** The original file plus a Problem column that says what is wrong with each row. */
export function errorFileCsv(job: ImportJobRecord, outcome: CheckOutcome): string {
  const byRow = new Map(outcome.rows.map((r) => [r.row, r]));
  const lines = [[...job.headers, 'Problem'].map(csvCell).join(',')];
  job.rows.forEach((raw, index) => {
    if (isBlankRow(raw)) return;
    const checked = byRow.get(index + 2);
    const text = checked?.problems.map((p) => p.message).join('; ') ?? '';
    const cells = job.headers.map((_, i) => csvCell(raw[i] ?? ''));
    lines.push([...cells, csvCell(text)].join(','));
  });
  return `${lines.join('\n')}\n`;
}

/* ---------- committing ---------- */

/** Test hook (like `failNextRequest`): make the next commit fail after this many students, to test that nothing is saved. */
export const importFault: { afterStudents: number | null } = { afterStudents: null };

export interface CommitResult {
  imported: number;
  linked: number;
}

function undoCreated(db: MockDb, studentIds: ReadonlySet<string>, familyIds: ReadonlySet<string>): void {
  db.enrolments = db.enrolments.filter((e) => !studentIds.has(e.studentId));
  db.studentConsents = db.studentConsents.filter((c) => !studentIds.has(c.studentId));
  db.subjectChoices = db.subjectChoices.filter((c) => !studentIds.has(c.studentId));
  db.studentDocuments = db.studentDocuments.filter((d) => !studentIds.has(d.studentId));
  db.students = db.students.filter((s) => !studentIds.has(s.id));
  db.guardians = db.guardians.filter((g) => !familyIds.has(g.familyId));
  db.families = db.families.filter((f) => !familyIds.has(f.id));
}

/**
 * Creates every student of the file, or none. The caller has checked access and that the file has no error rows.
 * Roll numbers: a division with numbers gets the joiners at the end; a division with none is numbered by the school rule.
 */
export function commitJob(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, job: ImportJobRecord, outcome: CheckOutcome, by: { name: string }, now: number, today: string): CommitResult {
  const createdStudents = new Set<string>();
  const createdFamilies = new Set<string>();
  let linked = 0;
  try {
    const reserved = outcome.rows.flatMap((r) => (r.parsed?.admissionNo ? [r.parsed.admissionNo] : []));
    const admissionYear = Number(today.slice(0, 4));
    const hadRolls = new Set<string>();
    for (const r of outcome.rows) {
      const d = r.parsed?.division;
      if (d && db.enrolments.some((e) => e.divisionId === d.id && e.roll !== undefined)) hadRolls.add(d.id);
    }
    const touched = new Map<string, DivisionRecord>();
    let n = 0;
    for (const r of outcome.rows) {
      const p = r.parsed;
      if (!p) throw new Error(`Row ${r.row} was not checked`);
      if (importFault.afterStudents !== null && n === importFault.afterStudents) {
        importFault.afterStudents = null;
        throw new Error('Simulated technical failure');
      }
      let admissionNo = p.admissionNo;
      if (!admissionNo) {
        admissionNo = nextAdmissionNo(db, school, admissionYear, reserved);
        reserved.push(admissionNo);
      }
      const familyBefore = familyOfMobile(db, school.id, p.guardian.mobile);
      const address = { line1: p.address ?? '', city: school.city, state: school.state, pin: p.pin ?? '' };
      const input: Parameters<typeof createStudent>[3] = {
        student: {
          admissionNo,
          firstName: p.firstName,
          lastName: p.lastName,
          gender: p.gender,
          dob: p.dob,
          nationality: 'Indian',
          medium: p.cls.medium,
          bpl: false,
          rte: false,
          apaarStatus: p.apaarId ? 'generated' : 'not_started',
          joinedOn: today,
          currentAddress: address,
          permanentAddress: null,
          importJobId: job.id,
          ...(p.middleName ? { middleName: p.middleName } : {}),
          ...(p.bloodGroup ? { bloodGroup: p.bloodGroup } : {}),
          ...(p.motherTongue ? { motherTongue: p.motherTongue } : {}),
          ...(p.previousSchool ? { previousSchool: p.previousSchool } : {}),
          ...(p.category ? { category: p.category } : {}),
          ...(p.religion ? { religion: p.religion } : {}),
          ...(p.aadhaarLast4 ? { aadhaarLast4: p.aadhaarLast4 } : {}),
          ...(p.apaarId ? { apaarId: p.apaarId } : {}),
        },
        guardian: { name: p.guardian.name, relation: p.guardian.relation, mobile: p.guardian.mobile },
        classId: p.cls.id,
        ...(p.division ? { divisionId: p.division.id } : {}),
        by: by.name,
        now,
      };
      const made = createStudent(db, school, year, input);
      createdStudents.add(made.student.id);
      if (made.newFamily) createdFamilies.add(made.family.id);
      else if (familyBefore && !createdFamilies.has(made.family.id)) linked += 1;

      // consent: one record per purpose, method signed form (brief 5.6)
      const guardian = db.guardians.find((g) => g.familyId === made.family.id && g.mobile === p.guardian.mobile);
      const purposes: ConsentPurpose[] = [];
      if (p.aadhaarLast4) purposes.push('aadhaar');
      if (p.category) purposes.push('category');
      if (p.religion) purposes.push('religion');
      if (p.apaarId) purposes.push('apaar');
      for (const purpose of purposes) {
        const rec: StudentConsentRecord = { id: id('csn'), studentId: made.student.id, guardianId: guardian?.id ?? '', purpose, method: 'signed_form', date: today, wordingVersion: CONSENT_WORDING_VERSION, recordedBy: job.consentConfirmedBy ?? by.name, recordedAt: now };
        db.studentConsents.push(rec);
      }
      if (p.elective) db.subjectChoices.push({ id: id('sch'), studentId: made.student.id, yearId: year.id, groupId: p.elective.groupId, subjectIds: [p.elective.subjectId] });

      if (p.division) {
        touched.set(p.division.id, p.division);
        if (hadRolls.has(p.division.id)) {
          const en = db.enrolments.find((e) => e.studentId === made.student.id && e.yearId === year.id);
          const roll = joinerRoll(db, p.division.id);
          if (en && roll !== undefined) en.roll = roll;
        }
      }
      n += 1;
    }
    // divisions that had no numbers yet get them by the rule of the school
    for (const d of touched.values()) {
      if (hadRolls.has(d.id)) continue;
      renumber(db, d, ruleOf(db, school.id));
      const cls = db.classes.find((c) => c.id === d.classId);
      notifyRollReady(db, d, cls ? divisionLabel(cls, d.name) : d.name);
    }
    recount(db, school.id);
    // the full Aadhaar numbers of the file are not kept
    for (const key of SENSITIVE) {
      const col = job.mapping[key];
      if (col === null || col === undefined || key === 'category' || key === 'religion') continue;
      for (const row of job.rows) if (row[col] !== undefined) row[col] = '';
    }
    job.status = 'imported';
    job.imported = n;
    job.linkedToFamilies = linked;
    job.createdStudentIds = [...createdStudents];
    job.createdFamilyIds = [...createdFamilies];
    job.finishedAt = now;
    delete job.expiresAt;
    return { imported: n, linked };
  } catch (e) {
    undoCreated(db, createdStudents, createdFamilies);
    recount(db, school.id);
    job.status = 'failed';
    job.failReason = e instanceof Error ? e.message : 'Unknown error';
    job.finishedAt = now;
    delete job.expiresAt;
    logEvent('student_import_failed', `Import of ${job.fileName} failed at ${school.name}. Nothing was saved.`, job.runByPersonId, 'failed');
    throw new HttpError(500, 'IMPORT_FAILED', 'The import failed. Nothing was saved.');
  }
}

/* ---------- history and roll back ---------- */

const HOUR = 3_600_000;

/** Students of a job who have had something recorded since the import, so it cannot be undone (later flows add fees, attendance and marks). */
export function changedSince(db: MockDb, job: ImportJobRecord): number {
  const since = job.finishedAt ?? job.startedAt;
  let n = 0;
  for (const sid of job.createdStudentIds) {
    const st = db.students.find((s) => s.id === sid);
    if (!st) continue;
    const touched =
      st.status !== 'active' ||
      db.studentCorrections.some((c) => c.studentId === sid) ||
      db.studentDocuments.some((d) => d.studentId === sid && d.uploadedAt > since) ||
      db.studentConsents.some((c) => c.studentId === sid && c.recordedAt > since);
    if (touched) n += 1;
  }
  return n;
}

/** Null when the job can be rolled back; otherwise the end of the sentence "This import cannot be rolled back because ...". */
export function rollBackReason(db: MockDb, job: ImportJobRecord, now: number): string | null {
  if (job.type !== 'students') return 'a photo upload cannot be undone. Upload the right photos again';
  if (job.status === 'rolled_back') return 'it was already rolled back';
  if (job.status !== 'imported') return 'only an import that finished can be rolled back';
  if (now - (job.finishedAt ?? 0) > IMPORT_ROLLBACK_HOURS * HOUR) return `it finished more than ${IMPORT_ROLLBACK_HOURS} hours ago`;
  const changed = changedSince(db, job);
  if (changed > 0) return `${changed} of its ${changed === 1 ? 'students has' : 'students have'} been changed since (status, corrections or papers)`;
  return null;
}

/** Removes what the job created. Admission numbers it gave out are never used again (BR-12-02). */
export function rollBackJob(db: MockDb, school: SchoolRecord, job: ImportJobRecord, by: { name: string }, now: number): number {
  const ids = new Set(job.createdStudentIds);
  const removed = db.students.filter((s) => ids.has(s.id));
  job.retiredAdmissionNos = [...(job.retiredAdmissionNos ?? []), ...removed.map((s) => s.admissionNo)];
  db.enrolments = db.enrolments.filter((e) => !ids.has(e.studentId));
  db.studentConsents = db.studentConsents.filter((c) => !ids.has(c.studentId));
  db.subjectChoices = db.subjectChoices.filter((c) => !ids.has(c.studentId));
  db.studentDocuments = db.studentDocuments.filter((d) => !ids.has(d.studentId));
  db.students = db.students.filter((s) => !ids.has(s.id));
  // a family the job made goes with it, unless someone has been added to it since
  const keep = new Set(db.students.map((s) => s.familyId));
  const gone = new Set(job.createdFamilyIds.filter((f) => !keep.has(f)));
  db.guardians = db.guardians.filter((g) => !gone.has(g.familyId));
  db.families = db.families.filter((f) => !gone.has(f.id));
  job.status = 'rolled_back';
  job.rolledBackAt = now;
  job.rolledBackBy = by.name;
  recount(db, school.id);
  return removed.length;
}

/** Drafts older than 7 days are removed (brief 5.7). */
export function purgeExpired(db: MockDb, schoolId: string, now: number): void {
  const gone = db.importJobs.filter((j) => j.schoolId === schoolId && j.status === 'draft' && (j.expiresAt ?? 0) <= now);
  if (gone.length === 0) return;
  db.importJobs = db.importJobs.filter((j) => !gone.includes(j));
  for (const j of gone) logEvent('student_import_draft_expired', `Draft ${j.fileName} expired`, j.runByPersonId);
}

export const openDraftOf = (db: MockDb, schoolId: string): ImportJobRecord | undefined => db.importJobs.find((j) => j.schoolId === schoolId && j.type === 'students' && j.status === 'draft');

/* ---------- photos ---------- */

export interface PhotoCheck {
  matched: (PhotoMatchDto & { fileKey: string })[];
  notMatched: PhotoProblemDto[];
  rejected: PhotoProblemDto[];
  withoutPhoto: WithoutPhotoDto[];
}

function placedText(db: MockDb, schoolId: string, st: StudentRecord): string {
  const en = db.enrolments.find((e) => e.studentId === st.id && e.schoolId === schoolId && (e.status === 'active' || e.status === 'detained'));
  if (!en) return '';
  const cls = db.classes.find((c) => c.id === en.classId);
  const d = en.divisionId ? db.divisions.find((x) => x.id === en.divisionId) : undefined;
  if (!cls) return '';
  return d ? divisionLabel(cls, d.name) : classText(cls);
}

/** Matches the names of the files of a zip to admission numbers. Nothing is saved. */
export function checkPhotos(db: MockDb, school: SchoolRecord, files: readonly { name: string; size: number }[], replaceExisting: boolean): PhotoCheck {
  const byKey = new Map<string, StudentRecord>();
  for (const s of db.students) if (s.schoolId === school.id) byKey.set(admissionKey(s.admissionNo), s);
  const matched: PhotoCheck['matched'] = [];
  const notMatched: PhotoProblemDto[] = [];
  const rejected: PhotoProblemDto[] = [];
  const used = new Set<string>();
  for (const f of files) {
    if (isZipJunk(f.name)) continue;
    const fileName = f.name.split(/[\\/]/).pop() ?? f.name;
    if (!/\.(jpe?g|png)$/i.test(fileName)) {
      rejected.push({ fileName, reason: STUDENT_PHOTO_ERROR });
      continue;
    }
    if (f.size <= 0) {
      rejected.push({ fileName, reason: 'The file is empty.' });
      continue;
    }
    if (f.size > STUDENT_PHOTO_MAX_BYTES) {
      rejected.push({ fileName, reason: 'This photo is larger than 2 MB.' });
      continue;
    }
    const key = admissionKey(photoStem(fileName));
    const st = byKey.get(key);
    if (!st) {
      notMatched.push({ fileName, reason: 'No student has this admission number.' });
      continue;
    }
    if (used.has(st.id)) {
      rejected.push({ fileName, reason: 'Another file in the zip already matches this student.' });
      continue;
    }
    used.add(st.id);
    matched.push({ fileKey: key, fileName, admissionNo: st.admissionNo, studentId: st.id, studentName: [st.firstName, st.lastName].join(' '), className: placedText(db, school.id, st), action: st.photoName ? (replaceExisting ? 'replace' : 'keep') : 'add' });
  }
  const withoutPhoto: WithoutPhotoDto[] = [];
  const year = db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');
  for (const en of db.enrolments) {
    if (!year || en.schoolId !== school.id || en.yearId !== year.id || (en.status !== 'active' && en.status !== 'detained')) continue;
    const st = db.students.find((s) => s.id === en.studentId);
    if (!st) continue;
    const addedNow = matched.some((m) => m.studentId === st.id && m.action !== 'keep');
    if (!st.photoName && !addedNow) withoutPhoto.push({ admissionNo: st.admissionNo, studentName: [st.firstName, st.lastName].join(' '), className: placedText(db, school.id, st) });
  }
  withoutPhoto.sort((a, b) => a.admissionNo.localeCompare(b.admissionNo, 'en', { numeric: true }));
  return { matched, notMatched, rejected, withoutPhoto };
}
