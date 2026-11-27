import { reportingFor } from '@/domain/examSchedule';
import type { DatePaperInputDto } from '@/api/dto/examSheet';
import type { ExamRecord, MockDb, SchoolRecord } from './db';
import type { ExamAccess } from './examAccess';
import { dayOf, settingsOf, type ExamX } from './examCore';
import { assignDuty, generateDuties, publishDuties } from './examDutyService';
import { sittingsOf } from './examSeatingCore';
import { finalizeSeating, generateSeating } from './examSeatingService';
import { ensureSheet, papersOfClass, sheetOf } from './examSheetCore';
import { saveDateSheet } from './examSheetService';

/**
 * Demo of Flow 15a-3 (relative to the build day, Current year). It runs the real services, so every row is one the app could have written, then removes
 * the side effects of the seed itself (outbox messages, audit events). Demo School Bopal, Half-yearly of Classes 9 and 10: Class 9 is Sent with hall
 * tickets (15a-2); Class 10 gets a Draft date sheet whose first two papers sit at the same times as Class 9, so those two sittings hold two classes. First
 * sitting: a Final seating plan (tickets carry the seat); second: a Draft plan; third: nothing. Invigilation duties are made for the first three
 * sittings, one duty of the second is left Unfilled, and the first two sittings are published (four or more teachers, On duty entries for the proxy board).
 * Satellite and Thaltej: nothing.
 */

const principalX = (db: MockDb, school: SchoolRecord, now: number): ExamX | null => {
  const lead = db.leaders.find((l) => l.schoolId === school.id && l.role === 'principal');
  const person = db.people.find((p) => p.id === lead?.personId);
  if (!person) return null;
  const acc: ExamAccess = { kind: 'principal', personId: person.id, personName: person.name, staffId: null, scope: 'all', write: true, viewSetup: true, principal: true, taught: null, roleText: 'Principal' };
  return { db, school, person, acc, now, today: dayOf(now), lock: null };
};

const classIdOf = (db: MockDb, e: ExamRecord, key: string): string | undefined => e.classIds.find((id) => db.classes.find((c) => c.id === id)?.key === key);

/** Class 10 gets the time of the first class 9 papers on their dates, so two classes sit together. */
function giveClassTenTheNineTimes(x: ExamX, e: ExamRecord, c9: string, c10: string): void {
  const nine = papersOfClass(e, c9).filter((p) => p.date && p.start && p.end).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
  const ten = papersOfClass(e, c10);
  if (nine.length < 3 || ten.length < 3) return;
  const rows: DatePaperInputDto[] = ten.map((p, i) => {
    const m = i < 3 ? nine[i] : undefined;
    return { paperId: p.id, date: m?.date ?? null, start: m?.start ?? null, end: m?.end ?? null, reporting: m ? reportingFor(m.start as string, settingsOf(x.db, x.school.id).reportingMinutes) : '', room: '' };
  });
  ensureSheet(x.db, e, c10, x.now);
  saveDateSheet(x, e.id, c10, { rows });
}

export function seedSeatingDemo(db: MockDb, now: number): void {
  const outbox = [...db.outbox];
  const events = [...db.events];
  try {
    const bop = db.schools.find((s) => s.id === 'sch_bop');
    const y = bop && db.academicYears.find((v) => v.schoolId === bop.id && v.status === 'current');
    const e = bop && y && db.exams.find((v) => v.schoolId === bop.id && v.yearId === y.id && v.name === 'Half-yearly' && v.classIds.some((id) => db.classes.find((c) => c.id === id)?.key === '9'));
    const x = bop ? principalX(db, bop, now) : null;
    const c9 = e && classIdOf(db, e, '9');
    const c10 = e && classIdOf(db, e, '10');
    if (!bop || !e || !x || !c9 || !c10 || sheetOf(db, e.id, c9)?.status !== 'sent') return;
    giveClassTenTheNineTimes(x, e, c9, c10);
    const sittings = sittingsOf(e, now).filter((s) => !s.over);
    const [s1, s2, s3] = sittings;
    if (!s1 || !s2 || !s3) return;
    generateSeating(x, e.id, s1.key, { clientRequestId: 'seed_seat_1' });
    finalizeSeating(x, e.id, s1.key, { clientRequestId: 'seed_final_1' });
    generateSeating(x, e.id, s2.key, { clientRequestId: 'seed_seat_2' });
    generateDuties(x, e.id, { sittingKeys: [s1.key, s2.key, s3.key], mode: 'fill', reserves: 1, clientRequestId: 'seed_duties' });
    // one duty of the second sitting loses its person: it stays Unfilled (red)
    const unfilled = db.examDuties.find((d) => d.examId === e.id && d.sittingKey === s2.key && d.role === 'invigilator' && d.status === 'assigned');
    if (unfilled) assignDuty(x, e.id, unfilled.id, { staffId: null, reason: 'Teacher is on a school trip', clientRequestId: 'seed_unfill' });
    publishDuties(x, e.id, { date: s1.date, confirm: true, clientRequestId: 'seed_publish_1' });
    if (s2.date !== s1.date) publishDuties(x, e.id, { date: s2.date, confirm: true, clientRequestId: 'seed_publish_2' });
  } finally {
    db.outbox.splice(0, db.outbox.length, ...outbox);
    db.events.splice(0, db.events.length, ...events);
  }
}
