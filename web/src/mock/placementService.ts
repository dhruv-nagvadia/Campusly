import { addDaysIso } from '@/domain/academic';
import { orderForRoll } from '@/domain/placement';
import { DEFAULT_ROLL_RULE, type RollRule } from '@/domain/students';
import type { DivisionRecord, DivisionRollRecord, EnrolmentRecord, MockDb, StudentRecord } from './db';
import { badRequest } from './http';
import { logEvent } from './services';
import { placedIn } from './studentService';
import { personName } from './timetableService';

/**
 * Flow 9 (divisions): the rules that touch several tables. Used by the placement handlers and by the import commit,
 * so a student placed by hand and one placed by an import behave the same. Nothing here checks who is calling.
 */

/* ---------- lookups ---------- */

export const ruleOf = (db: MockDb, schoolId: string): RollRule => db.rollSettings.find((r) => r.schoolId === schoolId)?.rule ?? DEFAULT_ROLL_RULE;

/** The roll record of a division, made on first use. */
export function rollRecord(db: MockDb, divisionId: string): DivisionRollRecord {
  let r = db.divisionRolls.find((x) => x.divisionId === divisionId);
  if (!r) {
    r = { divisionId, locked: false };
    db.divisionRolls.push(r);
  }
  return r;
}

export const isLocked = (db: MockDb, divisionId: string): boolean => db.divisionRolls.find((x) => x.divisionId === divisionId)?.locked ?? false;

export interface RosterRow {
  en: EnrolmentRecord;
  st: StudentRecord;
}

/** The students placed in a division now (Active and Detained), by roll number and then by name. */
export function rosterOf(db: MockDb, divisionId: string): RosterRow[] {
  const rows: RosterRow[] = [];
  for (const en of placedIn(db, divisionId)) {
    const st = db.students.find((s) => s.id === en.studentId);
    if (st) rows.push({ en, st });
  }
  return rows.sort((a, b) => (a.en.roll ?? Infinity) - (b.en.roll ?? Infinity) || a.st.firstName.localeCompare(b.st.firstName) || a.st.lastName.localeCompare(b.st.lastName));
}

/** Everyone in the division has a roll number. */
export const rollsApplied = (roster: readonly RosterRow[]): boolean => roster.length > 0 && roster.every((r) => r.en.roll !== undefined);

export function classTeacherOf(db: MockDb, d: DivisionRecord): string | null {
  const staff = d.classTeacherId ? db.staff.find((x) => x.id === d.classTeacherId) : undefined;
  return staff ? personName(db, staff) : null;
}

/** The person id of the class teacher, so a message can be addressed to them. */
export const classTeacherPersonId = (db: MockDb, d: DivisionRecord): string | undefined => (d.classTeacherId ? db.staff.find((x) => x.id === d.classTeacherId)?.personId : undefined);

/* ---------- roll numbers ---------- */

/**
 * The roll number a student gets on joining a division: the next one at the end when the division already has
 * numbers (a locked division is never renumbered, BR-13-03), nothing while nobody has one yet (the rule gives all of
 * them a number when it is applied).
 */
export function joinerRoll(db: MockDb, divisionId: string): number | undefined {
  const numbered = db.enrolments.some((e) => e.divisionId === divisionId && e.roll !== undefined);
  if (!numbered) return undefined;
  let top = 0;
  for (const e of db.enrolments) if (e.divisionId === divisionId && e.roll && e.roll > top) top = e.roll;
  return top + 1;
}

/** Renumbers the students of one division 1, 2, 3... by the rule. The caller has checked the division is not locked. */
export function renumber(db: MockDb, d: DivisionRecord, rule: RollRule): number {
  const roster = rosterOf(db, d.id);
  const ordered = orderForRoll(
    rule,
    roster.map((r) => ({ ...r.st, id: r.en.id })),
  );
  ordered.forEach((s, i) => {
    const en = roster.find((r) => r.en.id === s.id)?.en;
    if (en) en.roll = i + 1;
  });
  // a leaver's old number must not clash with the new list
  for (const e of db.enrolments) if (e.divisionId === d.id && !roster.some((r) => r.en.id === e.id)) delete e.roll;
  const rec = rollRecord(db, d.id);
  delete rec.confirmedBy;
  delete rec.confirmedAt;
  delete rec.problem;
  return ordered.length;
}

/** "Roll list ready" for the class teacher (brief section 8). There is no app inbox yet, so it goes to the event log. */
export function notifyRollReady(db: MockDb, d: DivisionRecord, label: string): void {
  const who = classTeacherOf(db, d);
  logEvent('roll_list_ready', `Roll numbers for ${label} are ready. Please check and confirm the list.${who ? ` (to ${who})` : ''}`, classTeacherPersonId(db, d));
}

/* ---------- moving a student ---------- */

/**
 * Puts the student in another division of the same class from a day, keeping the old division in the spells of the
 * enrolment (BR-13-07). The leaver's roll number stays unused; a joiner gets the next number at the end.
 */
export function moveEnrolment(db: MockDb, en: EnrolmentRecord, toDivisionId: string, effective: string, options: { pin?: boolean; reason?: string } = {}): void {
  const { pin, reason } = options;
  const spells = en.divisions;
  const last = spells[spells.length - 1];
  if (last && last.from === effective) {
    last.divisionId = toDivisionId;
    if (reason) last.reason = reason;
  } else {
    if (last) last.to = addDaysIso(effective, -1);
    spells.push(reason ? { divisionId: toDivisionId, from: effective, reason } : { divisionId: toDivisionId, from: effective });
  }
  delete en.roll;
  en.divisionId = toDivisionId;
  const roll = joinerRoll(db, toDivisionId);
  if (roll !== undefined) en.roll = roll;
  if (pin !== undefined) {
    if (pin) en.pinned = true;
    else delete en.pinned;
  }
  // a changed list must be checked again
  const rec = rollRecord(db, toDivisionId);
  delete rec.confirmedBy;
  delete rec.confirmedAt;
}

/** "<division> is full (<capacity>)" (BR-13-05). */
export const fullError = (label: string, capacity: number) => badRequest('DIVISION_FULL', `${label} is full (${capacity})`);
