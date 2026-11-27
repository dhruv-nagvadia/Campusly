/**
 * Flow 15a-2 contract: the date sheet, hall tickets and the family Exams tab. Screens a7 (date sheet) with the dialogs a8 (send) and a9 (syllabus),
 * a10 (hall tickets), a11 (hall ticket view and print, plus the public check page), a12 (parent Exams tab), a13 (student Exams tab) and a14 (Home
 * cards). Dates are yyyy-mm-dd, times `HH:MM`, `at` fields are epoch milliseconds. Every read carries `can` flags and a reason line for a disabled
 * control: the page never works them out.
 *
 * Names are prefixed `DateSheet`, `PaperSyllabus`, `HallTicket`, `ExamFamily` and `ExamJobs` so they never meet the 15a-1 shapes in `exams.ts`.
 * Cache tags: `ExamSchedule` (the date sheets, their changes and the family read) and `HallTickets`. Every write of the date sheet also invalidates
 * `Exams` (the exam list shows dated papers and the status) and `SchoolCalendar` (the Exam entry of the class).
 * Brief: docs/flows/15-exams-marks-results/0-requirements-15a-exams-datesheets.md (4 R17 to R38, 11 screens a7 to a14, section 21).
 */
import type { PaperCheckCode, PaperCheckState } from '@/domain/examSchedule';
import type { ExamProblemDto, ExamStatus, ExamType } from './exams';
import type { SubjectType } from '@/domain/boardPack';

export type { PaperCheckCode, PaperCheckState };

export type DateSheetStatus = 'none' | 'draft' | 'sent';

export interface PaperCheckDto {
  state: PaperCheckState;
  code: PaperCheckCode;
  /** "OK", "Holiday: Diwali", "Two papers on one day", "Time clash with Maths". */
  text: string;
}

export interface SyllabusChapterRefDto {
  id: string;
  name: string;
}

/* ---------- a7: the date sheet ---------- */

export interface DateSheetClassDto {
  classId: string;
  /** "Class 7" */
  label: string;
  papers: number;
  dated: number;
  status: DateSheetStatus;
  version: number;
  /** Rows with a failed check. */
  failed: number;
  /** The caller may change this class (exam cell scope). */
  inScope: boolean;
}

export interface DatePaperRowDto {
  paperId: string;
  subjectId: string;
  subjectName: string;
  subjectType: SubjectType;
  stream: string;
  streamName: string | null;
  date: string | null;
  /** "Wed" */
  day: string | null;
  start: string | null;
  end: string | null;
  reporting: string | null;
  /** Free text up to 40 characters; "" prints as "own classroom". */
  room: string;
  /** The paper maximum, for the exam cell's information. */
  max: number;
  teacherText: string;
  syllabusChapters: SyllabusChapterRefDto[];
  syllabusFreeText: string;
  /** Chapters and text as one line ("Ch 1, Ch 2. Revise tables"), "" when none. */
  syllabusText: string;
  /** A suggestion of the subject teacher waiting for the exam cell. */
  suggestion: { by: string; at: number; chapters: SyllabusChapterRefDto[]; text: string } | null;
  checks: PaperCheckDto[];
  check: PaperCheckDto;
  /** "Moved from 9 Dec" for 14 days after a change of a sent date sheet. */
  changedTag: string | null;
  /** The teacher of this paper may suggest a syllabus (or the exam cell). */
  canSuggest: boolean;
}

export interface DateSheetChangeDto {
  id: string;
  at: number;
  by: string;
  subjectName: string;
  field: 'date' | 'start' | 'end' | 'reporting' | 'room' | 'syllabus' | 'added' | 'removed';
  /** The phrase of the change ("Maths moved from 9 Dec to 11 Dec"). */
  text: string;
  old: string;
  new: string;
  version: number;
  families: number;
  urgent: boolean;
  ticketVersion: number | null;
  reason: string | null;
}

export interface DateSheetPublicationDto {
  status: DateSheetStatus;
  version: number;
  sentBy: string | null;
  sentAt: number | null;
  families: number | null;
  students: number | null;
  shortNoticeReason: string | null;
  allowTwo: boolean;
  /** "Sent to parents and students on 14 Nov by Anjali Mehta", or null. */
  sentLine: string | null;
}

export interface DateSheetSettingsDto {
  reportingMinutes: number;
  noticeDays: number;
  noticeMode: 'warn' | 'block';
}

export interface DateSheetDto {
  exam: { id: string; name: string; type: ExamType; termName: string; from: string | null; to: string | null; status: ExamStatus; yearId: string; yearName: string };
  classes: DateSheetClassDto[];
  classId: string;
  classLabel: string;
  publication: DateSheetPublicationDto;
  rows: DatePaperRowDto[];
  /** Changes of a sent date sheet, newest first. */
  changes: DateSheetChangeDto[];
  /** The draft banner ("The date sheet is a draft. Parents cannot see it yet. Exams start in 14 days."), or null once sent. */
  banner: string | null;
  /** Days from today to the first dated paper; null when none is dated. */
  daysToFirst: number | null;
  settings: DateSheetSettingsDto;
  /** For an internal assessment: "An internal assessment has no date sheet.", else null. */
  noSheetText: string | null;
  can: {
    edit: boolean;
    suggest: boolean;
    send: boolean;
    postpone: boolean;
    /** Exam cell: edit the syllabus of a paper. */
    editSyllabus: boolean;
    tickets: boolean;
    exportList: boolean;
  };
  /** Why the buttons are disabled (role, scope, closed year, frozen school), or null. */
  readOnlyReason: string | null;
  /** Why Send is disabled although the person may send ("The date sheet is already sent."), or null. */
  sendReason: string | null;
  limits: { roomMax: number; syllabusTextMax: number; reasonMax: number };
}

export interface DatePaperInputDto {
  paperId: string;
  date: string | null;
  start: string | null;
  end: string | null;
  /** "" computes it from the start and the school's reporting minutes. */
  reporting: string | null;
  room: string;
}

export interface DateSheetSaveInputDto {
  rows: DatePaperInputDto[];
  /** Two papers a day for this class. Omitted: unchanged. */
  allowTwo?: boolean;
  /** The reason of a change of a sent date sheet (optional, up to 200, shown to staff only). */
  reason?: string;
  clientRequestId?: string;
}

export interface DateSheetSaveResultDto {
  message: string;
  /** Date sheet version after the save (0 while Draft). */
  version: number;
  /** Number of change lines written (0 for a Draft). */
  changes: number;
  /** Families told by a change notice, or null for a Draft or a save that changed nothing. */
  told: { families: number; students: number; urgent: boolean; heldUntil: number | null } | null;
  /** Hall tickets replaced by a new version. */
  ticketsReplaced: number;
  warnings: ExamProblemDto[];
  duplicate: boolean;
}

export interface DateSheetSuggestInputDto {
  classIds: string[];
  twoPapersADay: boolean;
}

export interface DateSheetSuggestClassDto {
  classId: string;
  label: string;
  rows: { paperId: string; subjectName: string; date: string; start: string; end: string }[];
  unplaced: { paperId: string; subjectName: string }[];
  /** "2 papers do not fit before 5 Dec. Extend the exam or choose Two papers a day.", or null. */
  text: string | null;
}

export interface DateSheetSuggestDto {
  classes: DateSheetSuggestClassDto[];
}

export interface DateSheetSendPreviewDto {
  classId: string;
  label: string;
  examName: string;
  families: number;
  students: number;
  /** Students see the date sheet in the app from this class. */
  studentsSee: boolean;
  /** Papers without a syllabus (needs a confirmation). */
  noSyllabus: number;
  daysToFirst: number | null;
  noticeDays: number;
  noticeMode: 'warn' | 'block';
  /** Less notice than the setting: a reason is needed (mode Warn) or the Principal must send (mode Block). */
  shortNotice: boolean;
  /** Mode Block, short notice, the caller is not the Principal. */
  blocked: boolean;
  blockedReason: string | null;
  warnings: ExamProblemDto[];
  /** The message the families get. */
  text: string;
  /** Quiet hours: WhatsApp and SMS wait until this time ("07:00"); the app shows it at once. */
  quietUntil: string | null;
  canSend: boolean;
  /** Why Send cannot be pressed (failed checks, nothing dated, already sent), or null. */
  reason: string | null;
}

export interface DateSheetSendInputDto {
  confirmNoSyllabus?: boolean;
  shortNoticeReason?: string;
}

export interface DateSheetSendResultDto {
  message: string;
  version: number;
  families: number;
  students: number;
  whatsApp: number;
  sms: number;
  heldUntil: number | null;
}

export interface DateSheetPostponeInputDto {
  fromDate: string;
  toDate: string;
  reason?: string;
}

export interface DateSheetPostponeResultDto {
  message: string;
  papers: number;
  classes: number;
  families: number;
}

export interface DateSheetExportInputDto {
  /** `datesheet` (every class), `changes` or `missing` (hall tickets with missing details). */
  kind: 'datesheet' | 'changes' | 'missing';
  classId?: string;
}

/* ---------- a9: syllabus of one paper ---------- */

export interface PaperSyllabusChoiceDto {
  id: string;
  name: string;
  unit: string;
  /** "Taught" in a division of the class: listed first (R20). */
  taught: boolean;
}

export interface PaperSyllabusDto {
  paperId: string;
  subjectName: string;
  classLabel: string;
  /** The class has a published 14c syllabus for this subject. */
  hasSyllabus: boolean;
  chapters: PaperSyllabusChoiceDto[];
  selected: string[];
  text: string;
  suggestion: { by: string; at: number; chapters: SyllabusChapterRefDto[]; text: string } | null;
  can: { edit: boolean; suggest: boolean; accept: boolean };
  readOnlyReason: string | null;
  textMax: number;
}

export interface PaperSyllabusInputDto {
  chapterIds: string[];
  text: string;
}

export interface PaperSyllabusResultDto {
  message: string;
}

/* ---------- a10: hall tickets ---------- */

export interface HallTicketClassDto {
  classId: string;
  label: string;
  /** The date sheet of this class is Sent: tickets can be made. */
  sent: boolean;
  students: number;
  tickets: number;
  /** Students whose ticket is not ready or has a missing detail. */
  missing: number;
}

export interface HallTicketRowDto {
  ticketId: string | null;
  studentId: string;
  name: string;
  admissionNo: string;
  divisionLabel: string;
  roll: number | null;
  version: number | null;
  /** `none`: no ticket yet. */
  status: 'none' | 'current';
  /** "Roll number missing", "Photo missing". */
  missing: string[];
  /** The ticket can be shown to the family (a current ticket with a roll number). */
  ready: boolean;
  generatedAt: number | null;
}

export interface HallTicketsDto {
  exam: { id: string; name: string; yearName: string };
  classes: HallTicketClassDto[];
  classId: string;
  classLabel: string;
  rows: HallTicketRowDto[];
  counts: { students: number; tickets: number; notMade: number; missing: number };
  /** The students of the whole exam with something missing (the "Hall tickets with missing details" list). */
  missingList: { studentId: string; name: string; admissionNo: string; classLabel: string; missing: string[]; ticketId: string | null }[];
  /** "Hall tickets are made after the date sheet is sent." for a class whose sheet is not sent. */
  notSentText: string | null;
  can: { generate: boolean; print: boolean; lookup: boolean; exportList: boolean };
  readOnlyReason: string | null;
}

export interface HallTicketGenerateInputDto {
  /** Omitted: every class of the exam whose date sheet is Sent. */
  classIds?: string[];
}

export interface HallTicketGenerateResultDto {
  message: string;
  created: number;
  existing: number;
  /** Students with no roll number: no ticket was made for them. */
  notReady: number;
  families: number;
}

export interface HallTicketLookupDto {
  matches: { studentId: string; name: string; admissionNo: string; classLabel: string; ticketId: string | null; ready: boolean; text: string | null }[];
}

export interface HallTicketLogInputDto {
  kind: 'preview' | 'print' | 'download';
}

/* ---------- a11: one hall ticket ---------- */

export interface HallTicketPaperDto {
  subjectName: string;
  date: string;
  day: string;
  start: string;
  end: string;
  reporting: string;
  /** Room or seat, "Own classroom" when none. */
  room: string;
}

export interface HallTicketDto {
  id: string;
  version: number;
  /** "Hall ticket version 2" */
  versionText: string;
  status: 'current' | 'replaced';
  /** The 24 character code of the public check page. */
  code: string;
  exam: { id: string; name: string; termName: string; yearName: string };
  school: { name: string; logoName: string | null; udise: string; affiliationNo: string };
  student: { name: string; admissionNo: string; roll: number | null; classLabel: string; divisionLabel: string; photoName: string | null };
  papers: HallTicketPaperDto[];
  seat: string | null;
  instructions: string;
  showPhoto: boolean;
  showSignature: boolean;
  principalName: string | null;
  generatedAt: number;
  /** The date sheet changed after this ticket was made ("Updated"), shown to staff. */
  replacedText: string | null;
}

/** GET `/public/hall-ticket/:token`: no student name (R34). */
export interface HallTicketCheckDto {
  valid: boolean;
  examName: string | null;
  classLabel: string | null;
  version: number | null;
  /** "Valid, version 2", "Replaced by a newer version" or "Not a valid hall ticket". */
  text: string;
}

/* ---------- a12 and a13: the family Exams tab ---------- */

export interface ExamFamilyChildDto {
  studentId: string;
  name: string;
  classLabel: string;
}

export interface ExamFamilyPaperDto {
  paperId: string;
  subjectName: string;
  date: string;
  day: string;
  start: string | null;
  end: string | null;
  reporting: string | null;
  room: string;
  syllabus: string;
  /** "Syllabus" or "Covered so far" (from the 14c progress when nothing was saved). */
  syllabusLabel: string;
  changedTag: string | null;
}

export interface ExamFamilyTicketDto {
  ticketId: string | null;
  version: number | null;
  ready: boolean;
  /** "Hall ticket is not ready. Please contact the class teacher." or "Updated", or null. */
  text: string | null;
  updated: boolean;
}

export interface ExamFamilyExamDto {
  examId: string;
  name: string;
  termName: string;
  from: string;
  to: string;
  /** "12 days to go", "Today", "Started", "Over". */
  daysText: string;
  daysState: 'before' | 'today' | 'started' | 'over';
  papers: ExamFamilyPaperDto[];
  /** "Date sheet version 2, sent 14 Nov". */
  versionText: string;
  changes: { text: string; at: number }[];
  ticket: ExamFamilyTicketDto;
}

export type ExamFamilyState = 'ok' | 'no_child' | 'no_year' | 'no_exam' | 'not_shared' | 'not_yet' | 'closed';

export interface ExamFamilyDto {
  children: ExamFamilyChildDto[];
  childId: string | null;
  yearName: string | null;
  state: ExamFamilyState;
  /** The sentence for every state but `ok` ("The next exam's date sheet has not been shared yet."). */
  emptyText: string | null;
  exam: ExamFamilyExamDto | null;
  /** Exams after the next one with a Sent date sheet, one line each ("Annual, from 2 Mar"). */
  later: { examId: string; name: string; from: string; to: string }[];
  /** 15c fills these; here a plain sentence. 15c-1: `resultsText` becomes "You have 1 new result.", "2 results are shared." or the empty sentence. */
  resultsText: string;
  reportCardText: string;
  /** 15c-1: results of the shown child (or of the student) not opened yet; the Exams tab links to `/parent/exams/results` and `/student/exams/results`. Absent until the 15c-1 backend fills it. */
  resultsNew?: number;
  /** The Student tab: the student's own name and class; null for the Parent tab. */
  self: ExamFamilyChildDto | null;
}

/* ---------- jobs and Home ---------- */

export interface ExamJobsResultDto {
  message: string;
  /** Children who got an evening reminder in this run. */
  reminders: number;
  /** Late-send alerts to the Principal and the exam cell. */
  alerts: number;
  /** Held WhatsApp and SMS copies released. */
  released: number;
  /** 15a-3: teachers who got the "invigilation tomorrow" reminder in this run. Absent until the 15a-3 backend fills it. */
  dutyReminders?: number;
}

export interface ExamHomeDto {
  kind: 'cell' | 'teacher';
  /** The next exam with a dated paper, or null. */
  exam: { id: string; name: string; first: string; daysText: string } | null;
  classesSent: number;
  classesDraft: number;
  /** Classes of the exam with no date sheet saved yet. */
  classesNone: number;
  /** Classes whose date sheet is not sent although the exam starts within the notice days. */
  notSentSoon: number;
  ticketsMade: number;
  ticketsMissing: number;
  /** "Half-yearly starts in 12 days. 2 date sheets are not sent." */
  lines: string[];
}
