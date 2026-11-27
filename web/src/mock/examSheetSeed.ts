import { calAddDays } from '@/domain/calendar';
import { eachDate } from '@/domain/academic';
import { reportingFor, SUGGEST_MINUTES, SUGGEST_MINUTES_BOARD, SUGGEST_SECOND_START, SUGGEST_START, fromMin, toMin } from '@/domain/examSchedule';
import type { DatePaperInputDto } from '@/api/dto/examSheet';
import type { ExamRecord, MockDb, SchoolRecord } from './db';
import type { ExamAccess } from './examAccess';
import { dayOf, settingsOf, type ExamX } from './examCore';
import { resolveAudience } from './communicationDelivery';
import { dayOffFor, enrolledIn, ensureSheet, firstLast, papersOfClass, yearOfExam } from './examSheetCore';
import { saveDateSheet, sendDateSheet, syncCalendar } from './examSheetService';
import { generateTickets } from './examTicketService';

/**
 * Demo of Flow 15a-2 (relative to the build day, Current year). It runs the real services, so every row is one the app could have written, then removes
 * the side effects of the seed itself (outbox messages, audit events).
 *
 * The Periodic Test 1 papers that 15b-1 dated in the past (Bopal Classes 7, 9, 10; Satellite Class 6) get times and a Sent date sheet (version 1) sent
 * three weeks before the first paper; a paper that fell on a day off moves to the day before, and two papers of a day sit at 09:00 and 13:00. Bopal,
 * Half-yearly of Classes 6 to 8: Class 7 Sent 12 days before the first paper (two papers without a syllabus), hall tickets made, then one paper moved
 * two days ago (version 2, the tickets replaced, the "Moved from" tag); Class 6 and 8 Planned (nothing dated). Half-yearly of Classes 3 to 5: Class 5
 * Draft with a paper on a holiday and two papers on one day (the red rows). Half-yearly of Classes 9 and 10: Class 9 Sent with hall tickets (half of the
 * students have no photo, which is only a warning). Not seeded on purpose: a student without a roll number (the tests build one).
 */

const HOUR = 3_600_000;
const MIN_BOARD_CLASS = new Set(['9', '10', '11', '12']);
const SHORT_BEFORE = 12;

const principalX = (db: MockDb, school: SchoolRecord, now: number): ExamX | null => {
  const lead = db.leaders.find((l) => l.schoolId === school.id && l.role === 'principal');
  const person = db.people.find((p) => p.id === lead?.personId);
  if (!person) return null;
  const acc: ExamAccess = { kind: 'principal', personId: person.id, personName: person.name, staffId: null, scope: 'all', write: true, viewSetup: true, principal: true, taught: null, roleText: 'Principal' };
  return { db, school, person, acc, now, today: dayOf(now), lock: null };
};

const currentYearOf = (db: MockDb, school: SchoolRecord) => db.academicYears.find((y) => y.schoolId === school.id && y.status === 'current');

const examOf = (db: MockDb, school: SchoolRecord, name: string, classKey: string): ExamRecord | undefined => {
  const y = currentYearOf(db, school);
  return db.exams.find((e) => e.schoolId === school.id && e.yearId === y?.id && e.name === name && e.classIds.some((id) => db.classes.find((c) => c.id === id)?.key === classKey));
};

const classIdOf = (db: MockDb, e: ExamRecord, key: string): string | undefined => e.classIds.find((id) => db.classes.find((c) => c.id === id)?.key === key);

const slot = (key: string, second: boolean): { start: string; end: string } => {
  const start = second ? SUGGEST_SECOND_START : SUGGEST_START;
  return { start, end: fromMin(toMin(start) + (MIN_BOARD_CLASS.has(key) ? SUGGEST_MINUTES_BOARD : SUGGEST_MINUTES)) };
};

/** Gives the papers 15b-1 dated in the past their times and a Sent date sheet (the history the marks seed sits on). */
function sentHistory(db: MockDb, school: SchoolRecord, e: ExamRecord, key: string, now: number): void {
  const cid = classIdOf(db, e, key);
  const y = yearOfExam(db, e);
  const x = principalX(db, school, now);
  if (!cid || !y || !x) return;
  const off = dayOffFor(db, y);
  const papers = papersOfClass(e, cid).filter((p) => p.date).sort((a, b) => (a.date as string).localeCompare(b.date as string));
  const perDay = new Map<string, number>();
  let two = false;
  for (const p of papers) {
    let d = p.date as string;
    while (off(d) || (perDay.get(d) ?? 0) >= 2) d = calAddDays(d, -1);
    const n = perDay.get(d) ?? 0;
    perDay.set(d, n + 1);
    two = two || n > 0;
    const s = slot(key, n > 0);
    p.date = d;
    p.start = s.start;
    p.end = s.end;
    p.reporting = reportingFor(s.start, settingsOf(db, school.id).reportingMinutes);
  }
  const range = firstLast(e, cid);
  if (!range) return;
  const sheet = ensureSheet(db, e, cid, now);
  const aud = resolveAudience(db, school, e.yearId, { type: 'class', ids: [cid] });
  sheet.status = 'sent';
  sheet.version = 1;
  sheet.allowTwo = two;
  sheet.sentBy = x.person.name;
  sheet.sentAt = Date.parse(`${calAddDays(range.first, -21)}T10:00:00+05:30`);
  sheet.families = aud.familyIds.length;
  sheet.students = enrolledIn(db, e, cid).length;
  sheet.updatedAt = sheet.sentAt;
  // the 14a-3 seed test reads the calendar of Demo School Bopal only: the Satellite history has no calendar entry
  if (school.id === 'sch_bop') syncCalendar(db, school, e, cid, now);
}

/** One paper a day on consecutive teaching days from `first`, the Languages and Mathematics first as the Suggest dates does. */
function rowsFrom(e: ExamRecord, classKey: string, classId: string, days: readonly string[], skip = 0): DatePaperInputDto[] {
  const papers = papersOfClass(e, classId);
  return papers.map((p, i) => {
    const s = slot(classKey, false);
    return { paperId: p.id, date: days[i + skip] ?? null, start: s.start, end: s.end, reporting: '', room: i % 3 === 0 ? '' : `${classKey}-A` };
  });
}

function teachingDays(db: MockDb, e: ExamRecord, from: string, to: string): string[] {
  const y = yearOfExam(db, e);
  if (!y) return [];
  const off = dayOffFor(db, y);
  return eachDate(from, to).filter((d) => !off(d));
}

export function seedDateSheetDemo(db: MockDb, now: number): void {
  const outbox = [...db.outbox];
  const events = [...db.events];
  const today = dayOf(now);
  const bop = db.schools.find((s) => s.id === 'sch_bop');
  const sat = db.schools.find((s) => s.id === 'sch_sat');
  try {
    if (bop) {
      const e7 = examOf(db, bop, 'Periodic Test 1', '7');
      if (e7) sentHistory(db, bop, e7, '7', now);
      const e910 = examOf(db, bop, 'Periodic Test 1', '10');
      if (e910) {
        sentHistory(db, bop, e910, '9', now);
        sentHistory(db, bop, e910, '10', now);
      }
      halfYearly(db, bop, today, now);
    }
    if (sat) {
      const e6 = examOf(db, sat, 'Unit Test 1', '6');
      if (e6) sentHistory(db, sat, e6, '6', now);
    }
  } finally {
    db.outbox.splice(0, db.outbox.length, ...outbox);
    db.events.splice(0, db.events.length, ...events);
  }
}

function halfYearly(db: MockDb, school: SchoolRecord, today: string, now: number): void {
  const x = (at: number): ExamX | null => principalX(db, school, at);
  // Classes 6 to 8: Class 7 Sent with tickets, then one paper moved two days ago
  const e68 = examOf(db, school, 'Half-yearly', '7');
  const c7 = e68 && classIdOf(db, e68, '7');
  const x1 = x(now);
  if (e68 && c7 && x1) {
    const first = calAddDays(today, SHORT_BEFORE);
    e68.from = first;
    e68.to = calAddDays(first, 20);
    const days = teachingDays(db, e68, first, e68.to);
    saveDateSheet(x1, e68.id, c7, { rows: rowsFrom(e68, '7', c7, days) });
    const papers = papersOfClass(e68, c7);
    // two papers keep no syllabus, the others have a few words
    papers.forEach((p, i) => {
      if (i < papers.length - 2) p.syllabus = { chapters: [], text: `Chapters ${i + 1} to ${i + 3}. Revise the exercises.` };
    });
    sendDateSheet(x1, e68.id, c7, { confirmNoSyllabus: true });
    generateTickets(x1, e68.id, { classIds: [c7] });
    const mover = x(now - 2 * 24 * HOUR);
    const moved = papers[3];
    const target = days[days.length - 1];
    if (mover && moved && target) {
      const rows = rowsFrom(e68, '7', c7, days).map((r) => (r.paperId === moved.id ? { ...r, date: target } : r));
      saveDateSheet(mover, e68.id, c7, { rows, reason: 'Clash with the sports day practice' });
    }
  }
  // Classes 3 to 5: Class 5 Draft with a paper on a holiday and two papers on one day
  const e35 = examOf(db, school, 'Half-yearly', '5');
  const c5 = e35 && classIdOf(db, e35, '5');
  const x2 = x(now);
  if (e35 && c5 && x2) {
    const y = yearOfExam(db, e35);
    const holiday = db.holidays.filter((h) => h.yearId === y?.id && h.date > calAddDays(today, 14)).sort((a, b) => a.date.localeCompare(b.date))[0];
    const first = holiday ? calAddDays(holiday.date, -3) : calAddDays(today, 16);
    e35.from = first;
    e35.to = calAddDays(first, 18);
    const days = teachingDays(db, e35, first, e35.to);
    const rows = rowsFrom(e35, '5', c5, days);
    if (holiday && rows[1]) rows[1] = { ...rows[1], date: holiday.date };
    if (rows[3] && rows[2]) rows[3] = { ...rows[3], date: rows[2].date, ...slot('5', true) };
    saveDateSheet(x2, e35.id, c5, { rows });
  }
  // Classes 9 and 10: Class 9 Sent with hall tickets
  const e910 = examOf(db, school, 'Half-yearly', '9');
  const c9 = e910 && classIdOf(db, e910, '9');
  const x3 = x(now);
  if (e910 && c9 && x3) {
    const first = calAddDays(today, SHORT_BEFORE + 2);
    e910.from = first;
    e910.to = calAddDays(first, 22);
    const days = teachingDays(db, e910, first, e910.to);
    saveDateSheet(x3, e910.id, c9, { rows: rowsFrom(e910, '9', c9, days) });
    for (const p of papersOfClass(e910, c9)) p.syllabus = { chapters: [], text: 'Chapters 1 to 6. Revise the exercises and the sample paper.' };
    sendDateSheet(x3, e910.id, c9, {});
    generateTickets(x3, e910.id, { classIds: [c9] });
  }
}

