/**
 * Flow 14b-III contract: the behaviour log (screen b20), the points of one student by term (the `behaviourOf` hook of the report card remarks,
 * Flow 15) and the Home cards of notes to parents (screen b21). Points are derived from Sent notes (Appreciation +1, Behaviour -1) and are for
 * staff only: no DTO of this file is ever sent to a parent, a student or a Trustee. No note text and no mobile number appears anywhere here.
 * Dates are yyyy-mm-dd, months yyyy-mm, `at` fields epoch ms. Brief: docs/flows/14-communication-diary-syllabus/0-requirements-14b-diary.md
 * (3.8, 4 BL1 to BL5, 11 screens b20 and b21, 22 as built).
 */

import type { NoteCategory } from './diary';

/* ---------- the behaviour log (b20) ---------- */

/** One student in a list or a CSV row: counts of Sent notes in the chosen period, never note text. */
export interface BehaviourStudentRowDto {
  studentId: string;
  studentName: string;
  /** "5-A": the division the child is in now. */
  divisionLabel: string;
  roll: number | null;
  appreciation: number;
  behaviour: number;
  /** appreciation minus behaviour. */
  points: number;
  /** Two or more Behaviour notes in the period. */
  repeated: boolean;
}

export interface BehaviourDivisionRowDto {
  divisionId: string;
  /** "5-A" */
  label: string;
  appreciation: number;
  behaviour: number;
  points: number;
  /** Children with at least one counted note in the period. */
  students: number;
}

export interface BehaviourMonthRowDto {
  /** yyyy-mm */
  month: string;
  /** "October 2026" */
  label: string;
  appreciation: number;
  behaviour: number;
  points: number;
}

export interface BehaviourTilesDto {
  /** Sent Appreciation notes in the period and scope. */
  appreciation: number;
  /** Sent Behaviour notes in the period and scope. */
  behaviour: number;
  /** appreciation minus behaviour. */
  net: number;
  /** Children with at least one counted note (a child with both kinds counts once). */
  children: number;
  /** Children with an Appreciation note. */
  recognised: number;
  /** Children with a Behaviour note. */
  concerns: number;
}

export interface BehaviourLogDto {
  yearId: string;
  yearName: string;
  /** A Closed year is read only (BL5): the figures are the same, nothing can be changed anyway. */
  closed: boolean;
  years: { id: string; name: string; current: boolean }[];
  /** "Whole year 2026-27", "Term 1", "October 2026". */
  periodLabel: string;
  /** The filters as the server understood them (null = not set). */
  filters: { classId: string | null; divisionId: string | null; termId: string | null; month: string | null };
  /** Classes of the caller's scope, for the Class filter. */
  classes: { id: string; label: string }[];
  /** Divisions of the caller's scope, for the Division filter (`classId` narrows the list on the screen). */
  divisions: { id: string; label: string; classId: string }[];
  terms: { id: string; name: string }[];
  /** Months of the year up to today that can be chosen. */
  months: { value: string; label: string }[];
  tiles: BehaviourTilesDto;
  /** Up to 10 students with the most Appreciation notes. */
  mostAppreciated: BehaviourStudentRowDto[];
  /** Up to 10 students with Behaviour notes, the repeated ones first. */
  concerns: BehaviourStudentRowDto[];
  /** One row per division of the scope (the Division filter narrows it to one). */
  byDivision: BehaviourDivisionRowDto[];
  /** Month by month for the whole year in the scope and class or division filter (the period filter does not apply). */
  byMonth: BehaviourMonthRowDto[];
  /** "Your scope: Classes 6 to 10" for a Coordinator or Section Head, "Your division: 5-A" for a class teacher, else null. */
  scopeLine: string | null;
  /** "Points are for staff only." */
  staffOnly: string;
  /** The CSV of the log (no note text): the Principal and the leaders in scope. */
  can: { export: boolean };
  /** Why the CSV is not offered ("The class teacher reads the log but cannot download it."), else null. */
  readOnlyReason: string | null;
}

export interface BehaviourQueryArgs {
  schoolId: string;
  yearId?: string;
  classId?: string;
  divisionId?: string;
  /** A term of the year; not together with `month`. */
  termId?: string;
  /** yyyy-mm; not together with `termId`. */
  month?: string;
}

/* ---------- one student (the report card hook) ---------- */

export interface BehaviourNoteDto {
  noteId: string;
  category: NoteCategory;
  /** The day the note was sent. */
  day: string;
  /** +1, -1 or 0. */
  point: number;
  writerName: string;
}

/** `GET /diary/students/:studentId/behaviour`: points and the Sent notes of the term (never their text). */
export interface StudentBehaviourDto {
  studentId: string;
  studentName: string;
  yearId: string;
  yearName: string;
  /** The term asked for, else null (the whole year). */
  termId: string | null;
  periodLabel: string;
  appreciation: number;
  behaviour: number;
  points: number;
  /** Points of every term of the year, in order, for the remark screen. */
  byTerm: { termId: string; name: string; points: number }[];
  notes: BehaviourNoteDto[];
}

/* ---------- Home cards of notes to parents (b21, the notes half) ---------- */

/**
 * `GET /diary/home/notes`: the figures of the staff cards. A field that is null means the role has no such card; a role without a notes page
 * (Trustee, Receptionist, ...) gets every field null with a 200. The parent's card reads `newNotes` of the Diary child chips instead.
 */
export interface NotesHomeDto {
  /** A teacher: own Sent notes whose last reply is the parent's. */
  needsReply: number | null;
  /** A teacher: own notes a checker returned (they can edit and send again). */
  returned: number | null;
  /** A class teacher or co-class teacher: Sent notes of the own divisions not seen for the rule's school days. */
  notSeenInClass: number | null;
  /** The Coordinator, Section Head, Vice Principal and Principal: notes the person can decide now. */
  toCheck: number | null;
  /** The Principal: every note waiting for a check in the school. */
  waitingForApproval: number | null;
  /** The Principal: Sent notes of the whole school not seen for the rule's school days. */
  notSeenInSchool: number | null;
  /** The Principal: this month's figures (the same as the notes overview tiles). */
  month: { label: string; notes: number; appreciation: number; behaviour: number; acknowledgedPercent: number | null } | null;
  /** The rule's school days before a note is "not seen". */
  notSeenDays: number;
}
