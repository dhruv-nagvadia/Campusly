import type { MarkCellInputDto } from '@/api/dto/marks';
import { MARKS_SETTINGS_DEFAULTS } from '@/domain/marks';
import { decide } from './approvalService';
import type { ExamRecord, MarkSheetRecord, MockDb, PersonRecord, SchoolRecord } from './db';
import type { ExamAccess } from './examAccess';
import type { MarksAccess } from './marksAccess';
import { requestMarksChange } from './marksChange';
import { addDays, dayOf, ownerOf, passPercentOf, rosterIndex, sheetState, sheetsOfExam, subjectNameOf, divisionLabel, type MarksX } from './marksCore';
import { lockMarks } from './marksLocks';
import { giveGrace, moderationDto } from './marksModeration';
import { saveMarkSheet, sendBackMarkSheet } from './marksSave';
import { openMarksEntry } from './marksService';

/**
 * Demo of Flow 15b-1 (relative to the build day, Current year). It runs the real services, so every row is one the app could have written, then removes
 * the side effects of the seed itself (outbox messages, audit events, repeat keys).
 *
 * Bopal, Periodic Test 1 of Classes 6 to 8, Class 7 only (the date sheet is written here: the papers were on `today - 9` to `today - 5`), open with a
 * deadline in four days. 7-A English submitted with one AB; 7-A Hindi a draft (12 of 20); 7-A Mathematics submitted with a very low average (the Check
 * flag); 7-A Science entered on behalf by the Principal and submitted; 7-B English submitted and then sent back with a note; 7-B Mathematics submitted
 * and corrected once (version 3); 7-B Science a draft with ML; the other sheets not started. Periodic Test 1 of Classes 9 to 10, both classes open: Class
 * 9 on time, Class 10 past its deadline (the overdue state) with one draft sheet. Satellite, Unit Test 1 Class 6, open with its first sheets entered.
 * Not seeded on purpose: a joiner and a leaver (moving a student would change the division counts the Flow 6 to 14 tests read); the tests build them.
 */

const HOUR = 3_600_000;

const exam = (db: MockDb, school: SchoolRecord, name: string, classKey: string): ExamRecord | undefined =>
  db.exams.find((e) => e.schoolId === school.id && e.name === name && e.classIds.some((id) => db.classes.find((c) => c.id === id)?.key === classKey) && e.yearId === db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current')?.id);

const examAccessOf = (kind: ExamAccess['kind'], p: PersonRecord, staffId: string | null, roleText: string): ExamAccess => ({
  kind,
  personId: p.id,
  personName: p.name,
  staffId,
  scope: kind === 'principal' ? 'all' : [],
  write: kind === 'principal',
  viewSetup: kind === 'principal',
  principal: kind === 'principal',
  taught: kind === 'teacher' ? new Set<string>() : null,
  roleText,
});

export function principalX(db: MockDb, school: SchoolRecord, now: number): MarksX | null {
  const lead = db.leaders.find((l) => l.schoolId === school.id && l.role === 'principal');
  const person = db.people.find((p) => p.id === lead?.personId);
  if (!person) return null;
  const exam = examAccessOf('principal', person, null, 'Principal');
  const acc: MarksAccess = { exam, kind: 'principal', personId: person.id, personName: person.name, staffId: null, cell: true, all: true, seeAverages: true, ownDivisions: new Map() };
  return { db, school, person, acc, now, today: dayOf(now), lock: null };
}

/** The Principal of the school as the approvals engine knows them (the principal assignment), for the 15b-2 demo. */
export function assignedPrincipalX(db: MockDb, school: SchoolRecord, now: number): MarksX | null {
  const a = db.assignments.find((v) => v.roleKey === 'principal' && v.schoolId === school.id);
  const person = db.people.find((p) => p.id === a?.personId);
  if (!person) return null;
  const exam = examAccessOf('principal', person, null, 'Principal');
  const acc: MarksAccess = { exam, kind: 'principal', personId: person.id, personName: person.name, staffId: null, cell: true, all: true, seeAverages: true, ownDivisions: new Map() };
  return { db, school, person, acc, now, today: dayOf(now), lock: null };
}

export function teacherX(db: MockDb, school: SchoolRecord, staffId: string, now: number): MarksX | null {
  const st = db.staff.find((s) => s.id === staffId);
  const person = db.people.find((p) => p.id === st?.personId);
  if (!st || !person) return null;
  const exam = examAccessOf('teacher', person, st.id, 'Teacher');
  const acc: MarksAccess = { exam, kind: 'teacher', personId: person.id, personName: person.name, staffId: st.id, cell: false, all: false, seeAverages: true, ownDivisions: new Map() };
  return { db, school, person, acc, now, today: dayOf(now), lock: null };
}

let counter = 0;
export const rid = (): string => `seed-marks-${(counter += 1)}`;

/** Marks of a demo sheet: spread over the maximum, one AB when asked, deterministic. */
const valueFor = (i: number, max: number, mode: 'spread' | 'low'): string => (mode === 'low' ? String(2 + (i % 5)) : String(Math.max(Math.floor(max * 0.35), (i * 7 + 9) % (max + 1))));

function cellsFor(db: MockDb, e: ExamRecord, s: MarkSheetRecord, today: string, o: { limit?: number; mode?: 'spread' | 'low'; ab?: number; ml?: number; near?: boolean } = {}): MarkCellInputDto[] {
  const st = sheetState(db, e, s, rosterIndex(db, e.yearId), today);
  const comp = st.comps[0];
  if (!comp) return [];
  const pass = passPercentOf(db, e);
  const passMark = pass === null ? 0 : Math.ceil((pass * st.sheetMax) / 100 - 1e-9);
  // `near`: three students just under the pass mark (1, 2 and 1 marks), the rows moderation lists
  const nearBy = [1, 2, 1];
  return st.counted.slice(0, o.limit ?? st.counted.length).map((r, i) => ({
    studentId: r.student.id,
    componentId: comp.id,
    value: o.near && i < nearBy.length && passMark > 2 ? String(passMark - (nearBy[i] as number)) : i === o.ab ? 'AB' : i === o.ml ? 'ML' : valueFor(i, comp.max, o.mode ?? 'spread'),
  }));
}

const findSheet = (db: MockDb, e: ExamRecord, division: string, subject: string): MarkSheetRecord | undefined =>
  sheetsOfExam(db, e.id).find((s) => divisionLabel(db, s.divisionId) === division && subjectNameOf(db, s.subjectId) === subject);

/** Dates the papers of the classes (a seeded date sheet) from `today - back` one day apart, and leaves the exam without `from` and `to`. */
function dateClasses(db: MockDb, e: ExamRecord, classKeys: readonly string[], today: string, back: number): void {
  for (const classId of e.classIds) {
    const c = db.classes.find((v) => v.id === classId);
    if (!c || !classKeys.includes(c.key)) continue;
    e.papers
      .filter((p) => p.classId === classId)
      .forEach((p, i) => {
        p.date = addDays(today, -back + (i % 5));
      });
  }
}

function open(db: MockDb, school: SchoolRecord, e: ExamRecord, classKeys: readonly string[], deadline: string, now: number): void {
  const x = principalX(db, school, now - 30 * HOUR);
  if (!x) return;
  const classIds = e.classIds.filter((id) => classKeys.includes(db.classes.find((c) => c.id === id)?.key ?? ''));
  openMarksEntry(x, e, { classIds, deadline, clientRequestId: rid() });
}

/** The owner of the sheet saves (and submits). Falls back to the Principal on behalf when nobody is allocated. */
function enter(db: MockDb, school: SchoolRecord, e: ExamRecord, s: MarkSheetRecord, cells: MarkCellInputDto[], at: number, submit: boolean): void {
  const owner = ownerOf(db, s, dayOf(at));
  const x = owner.staffId ? teacherX(db, school, owner.staffId, at) : principalX(db, school, at);
  if (!x || cells.length === 0) return;
  saveMarkSheet(x, e, s, { cells, submit, baseRevision: s.revision, clientRequestId: rid(), clientSavedAt: at, ...(owner.staffId ? {} : { onBehalfReason: 'No teacher allocated yet' }) });
}

export function seedMarksDemo(db: MockDb, now: number): void {
  const outbox = [...db.outbox];
  const events = [...db.events];
  const today = dayOf(now);
  const bop = db.schools.find((s) => s.id === 'sch_bop');
  const sat = db.schools.find((s) => s.id === 'sch_sat');
  if (bop) {
    const e7 = exam(db, bop, 'Periodic Test 1', '7');
    if (e7) {
      dateClasses(db, e7, ['7'], today, 9);
      open(db, bop, e7, ['7'], addDays(today, 4), now);
      const sheet = (d: string, subject: string): MarkSheetRecord | undefined => findSheet(db, e7, d, subject);
      const cells = (s: MarkSheetRecord, o?: Parameters<typeof cellsFor>[4]): MarkCellInputDto[] => cellsFor(db, e7, s, today, o);
      const eng7a = sheet('7-A', 'English');
      if (eng7a) enter(db, bop, e7, eng7a, cells(eng7a, { ab: 3 }), now - 26 * HOUR, true);
      const hin7a = sheet('7-A', 'Hindi');
      if (hin7a) enter(db, bop, e7, hin7a, cells(hin7a, { limit: 12 }), now - 5 * HOUR, false);
      const mat7a = sheet('7-A', 'Mathematics');
      if (mat7a) enter(db, bop, e7, mat7a, cells(mat7a, { mode: 'low' }), now - 22 * HOUR, true);
      const sci7a = sheet('7-A', 'Science');
      const px = principalX(db, bop, now - 20 * HOUR);
      if (sci7a && px) saveMarkSheet(px, e7, sci7a, { cells: cells(sci7a), submit: true, onBehalfReason: 'Teacher was away on duty', baseRevision: 0, clientRequestId: rid(), clientSavedAt: px.now });
      const eng7b = sheet('7-B', 'English');
      if (eng7b) {
        enter(db, bop, e7, eng7b, cells(eng7b), now - 28 * HOUR, true);
        const bx = principalX(db, bop, now - 3 * HOUR);
        if (bx) sendBackMarkSheet(bx, e7, eng7b, { note: 'Please recheck the lowest marks.', clientRequestId: rid() });
      }
      const mat7b = sheet('7-B', 'Mathematics');
      if (mat7b) {
        enter(db, bop, e7, mat7b, cells(mat7b), now - 25 * HOUR, true);
        const first = cells(mat7b)[0];
        const owner = ownerOf(db, mat7b, today);
        const tx = owner.staffId ? teacherX(db, bop, owner.staffId, now - 2 * HOUR) : null;
        if (first && tx) saveMarkSheet(tx, e7, mat7b, { cells: [{ ...first, value: '19' }], baseRevision: mat7b.revision, clientRequestId: rid(), clientSavedAt: tx.now });
      }
      const sci7b = sheet('7-B', 'Science');
      if (sci7b) enter(db, bop, e7, sci7b, cells(sci7b, { limit: 5, ml: 1 }), now - 4 * HOUR, false);
    }
    const e910 = exam(db, bop, 'Periodic Test 1', '10');
    if (e910) {
      dateClasses(db, e910, ['9', '10'], today, 12);
      const k10 = e910.classIds.find((id) => db.classes.find((c) => c.id === id)?.key === '10');
      open(db, bop, e910, ['9'], addDays(today, 3), now);
      open(db, bop, e910, ['10'], today, now);
      const o10 = db.markOpens.find((o) => o.examId === e910.id && o.classId === k10);
      if (o10) {
        o10.deadline = addDays(today, -2);
        o10.openedOn = addDays(today, -8);
        o10.openedAt = now - 8 * 24 * HOUR;
      }
      const first10 = sheetsOfExam(db, e910.id).find((s) => s.classId === k10);
      if (first10) enter(db, bop, e910, first10, cellsFor(db, e910, first10, today, { limit: 8 }), now - 30 * HOUR, false);
      seedLockDemo(db, bop, e910, now);
    }
  }
  if (sat) {
    const e6 = exam(db, sat, 'Unit Test 1', '6');
    if (e6) {
      dateClasses(db, e6, ['6'], today, 8);
      open(db, sat, e6, ['6'], addDays(today, 6), now);
      const sheets = sheetsOfExam(db, e6.id).filter((s) => db.classes.find((c) => c.id === s.classId)?.key === '6');
      const [a, b] = sheets;
      if (a) enter(db, sat, e6, a, cellsFor(db, e6, a, today), now - 6 * HOUR, true);
      if (b) enter(db, sat, e6, b, cellsFor(db, e6, b, today, { limit: 6 }), now - 2 * HOUR, false);
    }
  }
  db.outbox.splice(0, db.outbox.length, ...outbox);
  db.events.splice(0, db.events.length, ...events);
  db.markRequests.length = 0;
}

/**
 * Flow 15b-2 demo: Periodic Test 1 of Class 9 (Bopal) is fully entered, locked by the Principal, three papers of 9-A Mathematics sit just under the pass mark
 * (one got grace, two wait), one marks change was approved and one waits. The school lets Periodic tests have grace (a settings row; the default is Term exam
 * only), so the moderation page has something to show. Class 7 and Class 10 are untouched, so the 15b-1 numbers stay as they were.
 */
function seedLockDemo(db: MockDb, school: SchoolRecord, e: ExamRecord, now: number): void {
  const k9 = e.classIds.find((id) => db.classes.find((c) => c.id === id)?.key === '9');
  const px = assignedPrincipalX(db, school, now - 18 * HOUR);
  if (!k9 || !px) return;
  const today = dayOf(now);
  const sheets = sheetsOfExam(db, e.id).filter((s) => s.classId === k9);
  for (const sh of sheets) {
    const near = divisionLabel(db, sh.divisionId) === '9-A' && subjectNameOf(db, sh.subjectId) === 'Mathematics';
    enter(db, school, e, sh, cellsFor(db, e, sh, today, near ? { near: true } : {}), now - 22 * HOUR, true);
  }
  db.marksSettings.push({ schoolId: school.id, values: { ...MARKS_SETTINGS_DEFAULTS, graceExamTypes: ['term_exam', 'periodic_test'] }, updatedBy: px.person.id, updatedAt: now - 40 * 24 * HOUR });
  lockMarks(px, e, { classIds: [k9], confirm: true, clientRequestId: rid() });
  const lines = moderationDto({ ...px, now: now - 16 * HOUR }, { examId: e.id, classId: k9 }).lines;
  const first = lines[0];
  if (first) giveGrace({ ...px, now: now - 16 * HOUR }, e, { examId: e.id, classId: k9, lines: [{ studentId: first.studentId, subjectId: first.subjectId, marks: first.giveMax }], reason: 'Close to the pass mark', clientRequestId: rid() });
  const find = (division: string, subject: string): { s: MarkSheetRecord; owner: MarksX | null } | null => {
    const s = sheets.find((v) => divisionLabel(db, v.divisionId) === division && subjectNameOf(db, v.subjectId) === subject);
    if (!s) return null;
    const o = ownerOf(db, s, today);
    return { s, owner: o.staffId ? teacherX(db, school, o.staffId, now - 8 * HOUR) : null };
  };
  const ask = (target: { s: MarkSheetRecord; owner: MarksX | null } | null, index: number, value: (max: number) => string, reason: string, at: number) => {
    const x = target?.owner;
    if (!target || !x) return null;
    const st = sheetState(db, e, target.s, rosterIndex(db, e.yearId), today);
    const row = st.counted[index];
    const comp = st.comps[0];
    if (!row || !comp) return null;
    return requestMarksChange({ ...x, now: at }, e, target.s, { studentId: row.student.id, componentId: comp.id, newValue: value(comp.max), reason, clientRequestId: rid() });
  };
  const done = ask(find('9-A', 'English'), 5, (max) => String(max - 1), 'Total was added up wrong on the answer sheet.', now - 10 * HOUR);
  const req = done ? db.approvalRequests.find((r) => r.id === done.requestId) : undefined;
  if (req) decide(db, req, px.person, 'Approved', { note: 'Checked the answer sheet.' }, now - 6 * HOUR, today);
  ask(find('9-A', 'Mathematics'), 6, (max) => String(max - 2), 'Second page was not marked.', now - 3 * HOUR);
}
