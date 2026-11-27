import type { ExamFamilyChildDto, ExamFamilyDto, ExamFamilyExamDto, ExamFamilyPaperDto, ExamFamilyState, ExamHomeDto, ExamJobsResultDto, HallTicketDto } from '@/api/dto/examSheet';
import { shortDate } from '@/domain/calendar';
import { EXAM_TEXTS } from '@/domain/exams';
import { CHANGED_TAG_DAYS, changePhrase, countdown, daysToFirst, dayShort, DS_TEXTS, lateAlertText, reminderMessage, reminderWindow, syllabusText } from '@/domain/examSchedule';
import { id } from '@/lib/ids';
import { tellStaff } from './attendanceNotify';
import type { AcademicYearRecord, EnrolmentRecord, ExamPaperRecord, ExamRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { classLabel, classesOfYear, dayOf, examCellPersons, settingsOf, type ExamX } from './examCore';
import { releaseExamNotices, notifyClasses } from './examNotify';
import { sendDutyReminders } from './examDutyService';
import { reconcileSchool } from './examSeatingReconcile';
import { finalSeatsOf, livePlansOf } from './examSeatTexts';
import { byDate, classById, enrolledIn, firstLast, papersOfClass, sheetOf, studentsSee } from './examSheetCore';
import { changedTagOf, coveredChapters, examHasSheet } from './examSheetViews';
import { buildTicket, currentTicket, logTicketFor } from './examTicketService';
import { visibleClassIds, visibleExams } from './examViews';
import { forbidden, notFound } from './http';

/**
 * The family side and the clock of Flow 15a-2: the Exams tab of a parent (a12) and of a student (a13), the Home cards (a14) and the jobs (R26, R36).
 * The mock has no clock: the jobs run on the first family or Home read after their time and on "Run exam jobs now" (D11). Every job is idempotent:
 * an evening reminder runs once per exam, class and paper day; a late-send alert once per exam and day.
 */

export interface FamilyCtx {
  db: MockDb;
  school: SchoolRecord;
  now: number;
  today: string;
}

const activeEnrolment = (db: MockDb, studentId: string, yearId: string): EnrolmentRecord | undefined =>
  db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId && (e.status === 'active' || e.status === 'detained'));

const currentYear = (db: MockDb, schoolId: string): AcademicYearRecord | undefined => db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current');

/* ---------- the jobs ---------- */

export interface JobCounts {
  reminders: number;
  alerts: number;
  released: number;
  /** 15a-3: teachers who got the "invigilation tomorrow" reminder. */
  dutyReminders: number;
}

/** Evening reminders, the late-send alert and the held messages that are due. Safe to call at every read. */
export function tickExamJobs(db: MockDb, school: SchoolRecord, now: number, today: string): JobCounts {
  const out: JobCounts = { reminders: 0, alerts: 0, released: 0, dutyReminders: 0 };
  out.released = releaseExamNotices(db, school, now);
  const y = currentYear(db, school.id);
  if (!y) return out;
  // 15a-3 (DU9, DU12): a duty whose person went on leave is Unfilled before the reminder goes out; then the evening reminder of the duties
  reconcileSchool(db, school, now, today);
  out.dutyReminders = sendDutyReminders(db, school, now, today);
  const settings = settingsOf(db, school.id);
  for (const e of db.exams) {
    if (e.schoolId !== school.id || e.yearId !== y.id || !examHasSheet(e)) continue;
    // the evening reminder of every paper day (R26)
    for (const cid of e.classIds) {
      const sheet = sheetOf(db, e.id, cid);
      if (!sheet || sheet.status !== 'sent') continue;
      const days = [...new Set(papersOfClass(e, cid).filter((p) => p.date).map((p) => p.date as string))].sort();
      for (const d of days) {
        const w = reminderWindow(d, settings.reminderTime);
        if (now < w.from || now >= w.to) continue;
        if (db.examJobs.some((j) => j.kind === 'reminder' && j.examId === e.id && j.classId === cid && j.date === d)) continue;
        const dayPapers = papersOfClass(e, cid).filter((p) => p.date === d).sort(byDate);
        const textOf = (seats: Record<string, string> | undefined): string =>
          reminderMessage(dayPapers.map((p) => ({ subject: db.subjects.find((s) => s.id === p.subjectId)?.name ?? '', reporting: p.reporting ?? null, room: seats?.[p.id] ?? p.room ?? '' })));
        const children = enrolledIn(db, e, cid);
        let families = 0;
        if (livePlansOf(db, e.id).some((pl) => pl.status === 'final')) {
          // 15a-3: a family gets the room and seat of its own child from the Final plan: one message for each distinct text
          const groups = new Map<string, string[]>();
          for (const { st } of children) {
            const text = textOf(finalSeatsOf(db, e, st.id));
            groups.set(text, [...(groups.get(text) ?? []), st.familyId]);
          }
          for (const [text, familyIds] of groups) families += notifyClasses(db, school, e, [cid], { kind: 'reminder', text, version: sheet.version, familyIds }, now).families;
        } else {
          families = notifyClasses(db, school, e, [cid], { kind: 'reminder', text: textOf(undefined), version: sheet.version }, now).families;
        }
        db.examJobs.push({ id: id('exj'), schoolId: school.id, kind: 'reminder', examId: e.id, classId: cid, date: d, at: now, count: families });
        out.reminders += children.length;
      }
    }
    // the late-send alert (R36): the exam starts within the notice days and a class has no sent date sheet
    const range = firstLast(e);
    const first = range?.first ?? e.from;
    if (!first) continue;
    const days = daysToFirst(today, first);
    if (days < 0 || days > settings.noticeDays) continue;
    const unsent = e.classIds.filter((cid) => papersOfClass(e, cid).length > 0 && sheetOf(db, e.id, cid)?.status !== 'sent');
    if (unsent.length === 0) continue;
    if (db.examJobs.some((j) => j.kind === 'late_alert' && j.examId === e.id && j.date === today)) continue;
    const persons = examCellPersons(db, school, e.groupId, today);
    for (const p of persons) tellStaff(p, lateAlertText(e.name, days));
    db.examJobs.push({ id: id('exj'), schoolId: school.id, kind: 'late_alert', examId: e.id, classId: '', date: today, at: now, count: persons.length });
    out.alerts += 1;
  }
  return out;
}

export function runExamJobs(x: ExamX): ExamJobsResultDto {
  if (x.acc.kind === 'teacher' || x.acc.kind === 'trustee') throw forbidden('NOT_ALLOWED', EXAM_TEXTS.denied);
  const r = tickExamJobs(x.db, x.school, x.now, x.today);
  const parts: string[] = [];
  if (r.reminders > 0) parts.push(`${r.reminders} ${r.reminders === 1 ? 'child' : 'children'} reminded for tomorrow`);
  if (r.alerts > 0) parts.push(`${r.alerts} late-send ${r.alerts === 1 ? 'alert' : 'alerts'} sent`);
  if (r.dutyReminders > 0) parts.push(`${r.dutyReminders} ${r.dutyReminders === 1 ? 'teacher' : 'teachers'} reminded of a duty tomorrow`);
  if (r.released > 0) parts.push(`${r.released} held ${r.released === 1 ? 'message' : 'messages'} sent`);
  return { message: parts.length > 0 ? `${parts.join(', ')}.` : 'Nothing to do now.', reminders: r.reminders, alerts: r.alerts, released: r.released, dutyReminders: r.dutyReminders };
}

/* ---------- the Exams tab (a12, a13) ---------- */

const childDto = (db: MockDb, s: StudentRecord, y: AcademicYearRecord): ExamFamilyChildDto => {
  const en = activeEnrolment(db, s.id, y.id);
  const cls = en ? classById(db, en.classId) : undefined;
  return { studentId: s.id, name: s.firstName, classLabel: cls ? classLabel(cls, classesOfYear(db, s.schoolId, y.id)) : '' };
};

const empty = (state: ExamFamilyState, text: string | null, year: string | null, children: ExamFamilyChildDto[], childId: string | null, self: ExamFamilyChildDto | null): ExamFamilyDto => ({
  children,
  childId,
  yearName: year,
  state,
  emptyText: text,
  exam: null,
  later: [],
  resultsText: DS_TEXTS.noResults,
  reportCardText: DS_TEXTS.noReportCard,
  self,
});

function paperDto(c: FamilyCtx, e: ExamRecord, p: ExamPaperRecord, seats?: Record<string, string>): ExamFamilyPaperDto {
  const saved = syllabusText(p.syllabus);
  const covered = saved ? '' : coveredChapters(c.db, e, p);
  return {
    paperId: p.id,
    subjectName: c.db.subjects.find((s) => s.id === p.subjectId)?.name ?? '',
    date: p.date as string,
    day: dayShort(p.date as string),
    start: p.start ?? null,
    end: p.end ?? null,
    reporting: p.reporting ?? null,
    // 15a-3: a Final seating plan gives "Room 210, seat 23"; until then the room text of the paper
    room: seats?.[p.id] ?? (p.room || DS_TEXTS.roomDefault),
    syllabus: saved || covered,
    syllabusLabel: saved || !covered ? DS_TEXTS.syllabus : DS_TEXTS.coveredSoFar,
    changedTag: changedTagOf(c.db, p.id, c.now),
  };
}

function examDto(c: FamilyCtx, e: ExamRecord, s: StudentRecord, en: EnrolmentRecord, y: AcademicYearRecord): ExamFamilyExamDto {
  const { db } = c;
  const sheet = sheetOf(db, e.id, en.classId);
  const papers = papersOfClass(e, en.classId).filter((p) => p.date).sort(byDate);
  const range = firstLast(e, en.classId) as { first: string; last: string };
  const cd = countdown(c.today, range.first, range.last);
  const t = currentTicket(db, e.id, s.id);
  const ready = !!t && t.roll !== null;
  const text = ready ? (t && t.version > 1 ? 'Updated' : null) : t ? DS_TEXTS.ticketNotReady : en.roll === undefined ? DS_TEXTS.ticketNotReady : DS_TEXTS.ticketNone;
  const changes = db.examChanges
    .filter((v) => v.examId === e.id && v.classId === en.classId && c.now - v.at < CHANGED_TAG_DAYS * 86_400_000)
    .sort((a, b) => b.at - a.at)
    .slice(0, 6)
    .map((v) => ({ text: changePhrase({ subject: v.subject, field: v.field, old: v.old, new: v.new }), at: v.at }));
  return {
    examId: e.id,
    name: e.name,
    termName: y.terms.find((tm) => tm.id === e.termId)?.name ?? '',
    from: range.first,
    to: range.last,
    daysText: cd.text,
    daysState: cd.state,
    papers: papers.map((p) => paperDto(c, e, p, finalSeatsOf(db, e, s.id))),
    versionText: `Date sheet version ${sheet?.version ?? 1}${sheet?.sentAt ? `, sent ${shortDate(dayOf(sheet.sentAt))}` : ''}`,
    changes,
    ticket: { ticketId: ready && t ? t.id : null, version: t?.version ?? null, ready, text, updated: ready && !!t && t.version > 1 },
  };
}

/** The read mark of a date sheet version (R22): the family opened the Exams tab. */
function markRead(c: FamilyCtx, e: ExamRecord, classId: string, s: StudentRecord, version: number): void {
  const { db } = c;
  if (db.examReads.some((r) => r.examId === e.id && r.classId === classId && r.familyId === s.familyId && r.version === version)) return;
  db.examReads.push({ schoolId: c.school.id, examId: e.id, classId, familyId: s.familyId, version, at: c.now });
}

export function familyExamsDto(c: FamilyCtx, kids: StudentRecord[], childId: string | undefined, mode: 'parent' | 'student', peek = false): ExamFamilyDto {
  const { db, school } = c;
  tickExamJobs(db, school, c.now, c.today);
  const y = currentYear(db, school.id);
  if (!y) {
    const closed = db.academicYears.filter((v) => v.schoolId === school.id && v.status === 'closed').sort((a, b) => b.start.localeCompare(a.start))[0];
    return closed ? empty('closed', DS_TEXTS.closedYear(closed.name), closed.name, [], null, null) : empty('no_year', 'There is no current academic year yet.', null, [], null, null);
  }
  if (childId && !kids.some((s) => s.id === childId)) throw notFound('This child was not found.');
  const inYear = kids.filter((s) => !!activeEnrolment(db, s.id, y.id));
  const children = inYear.map((s) => childDto(db, s, y));
  const chosen = (childId ? inYear.find((s) => s.id === childId) : inYear[0]) ?? null;
  const self = mode === 'student' && chosen ? (children.find((v) => v.studentId === chosen.id) ?? null) : null;
  if (!chosen) return empty('no_child', 'Your child is not enrolled in the current year.', y.name, children, null, self);
  const en = activeEnrolment(db, chosen.id, y.id) as EnrolmentRecord;
  const cls = classById(db, en.classId);
  if (mode === 'student' && cls && !studentsSee(db, school.id, cls.key)) return empty('not_yet', 'Your date sheet is shared with your parents.', y.name, children, chosen.id, self);
  const exams = db.exams.filter((e) => e.schoolId === school.id && e.yearId === y.id && examHasSheet(e) && e.classIds.includes(en.classId));
  if (exams.length === 0) return empty('no_exam', DS_TEXTS.noExam, y.name, children, chosen.id, self);
  const sent = exams
    .filter((e) => sheetOf(db, e.id, en.classId)?.status === 'sent' && !!firstLast(e, en.classId))
    .sort((a, b) => (firstLast(a, en.classId)?.first ?? '').localeCompare(firstLast(b, en.classId)?.first ?? ''));
  if (sent.length === 0) return empty('not_shared', DS_TEXTS.notSharedYet, y.name, children, chosen.id, self);
  const upcoming = sent.filter((e) => (firstLast(e, en.classId)?.last ?? '') >= c.today);
  const next = upcoming[0] ?? (sent[sent.length - 1] as ExamRecord);
  const dto = examDto(c, next, chosen, en, y);
  if (mode === 'parent' && !peek) markRead(c, next, en.classId, chosen, sheetOf(db, next.id, en.classId)?.version ?? 1);
  return {
    children,
    childId: chosen.id,
    yearName: y.name,
    state: 'ok',
    emptyText: null,
    exam: dto,
    later: upcoming
      .filter((e) => e.id !== next.id)
      .map((e) => {
        const r = firstLast(e, en.classId) as { first: string; last: string };
        return { examId: e.id, name: e.name, from: r.first, to: r.last };
      }),
    resultsText: DS_TEXTS.noResults,
    reportCardText: DS_TEXTS.noReportCard,
    self,
  };
}

/** One ticket for a family: the child must be one of the caller's children (the parent) or the student. Opening it is logged. */
export function familyTicket(c: FamilyCtx, kids: StudentRecord[], ticketId: string | undefined): HallTicketDto {
  const t = c.db.hallTickets.find((v) => v.id === ticketId && v.schoolId === c.school.id);
  if (!t || !kids.some((s) => s.id === t.studentId)) throw notFound('This hall ticket was not found.');
  return buildTicket(c.db, c.school, t);
}

export function familyTicketLog(c: FamilyCtx, kids: StudentRecord[], ticketId: string | undefined, role: 'parent' | 'student', by: string, kind: 'preview' | 'print' | 'download'): { ok: true } {
  familyTicket(c, kids, ticketId);
  const t = c.db.hallTickets.find((v) => v.id === ticketId);
  if (t) logTicketFor(c.db, t, by, role, { kind }, c.now);
  return { ok: true };
}

/* ---------- Home (a14) ---------- */

export function examHomeDto(x: ExamX): ExamHomeDto {
  const { db, school } = x;
  if (x.acc.kind === 'office' || x.acc.kind === 'trustee') throw forbidden('NOT_ALLOWED', EXAM_TEXTS.denied);
  tickExamJobs(db, school, x.now, x.today);
  const kind = x.acc.kind === 'teacher' ? 'teacher' : 'cell';
  const none: ExamHomeDto = { kind, exam: null, classesSent: 0, classesDraft: 0, classesNone: 0, notSentSoon: 0, ticketsMade: 0, ticketsMissing: 0, lines: [] };
  const y = currentYear(db, school.id);
  if (!y) return none;
  const settings = settingsOf(db, school.id);
  const exams = visibleExams(x, y.id)
    .filter((e) => examHasSheet(e) && !!firstLast(e) && (firstLast(e)?.last ?? '') >= x.today)
    .sort((a, b) => (firstLast(a)?.first ?? '').localeCompare(firstLast(b)?.first ?? ''));
  const e = exams[0];
  if (!e) return none;
  const range = firstLast(e) as { first: string; last: string };
  const days = daysToFirst(x.today, range.first);
  const ids = visibleClassIds(x, e).filter((cid) => papersOfClass(e, cid).length > 0);
  let sent = 0;
  let draft = 0;
  let nothing = 0;
  let soon = 0;
  let made = 0;
  let missing = 0;
  for (const cid of ids) {
    const s = sheetOf(db, e.id, cid);
    if (s?.status === 'sent') {
      sent += 1;
      const rows = enrolledIn(db, e, cid);
      const tickets = rows.filter(({ st }) => !!currentTicket(db, e.id, st.id)).length;
      made += tickets;
      missing += rows.length - tickets;
    } else {
      if (s) draft += 1;
      else nothing += 1;
      if (days <= settings.noticeDays) soon += 1;
    }
  }
  const lines: string[] = [];
  const when = days > 0 ? `starts in ${days} ${days === 1 ? 'day' : 'days'}` : days === 0 ? 'starts today' : 'has started';
  const unsent = draft + nothing;
  lines.push(`${e.name} ${when}.${unsent > 0 ? ` ${unsent} ${unsent === 1 ? 'date sheet is' : 'date sheets are'} not sent.` : ''}`);
  if (sent > 0 && missing > 0) lines.push(`${missing} ${missing === 1 ? 'hall ticket is' : 'hall tickets are'} not made yet.`);
  return {
    kind,
    exam: { id: e.id, name: e.name, first: range.first, daysText: countdown(x.today, range.first, range.last).text },
    classesSent: sent,
    classesDraft: draft,
    classesNone: nothing,
    notSentSoon: soon,
    ticketsMade: made,
    ticketsMissing: missing,
    lines,
  };
}
