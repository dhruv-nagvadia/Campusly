import type { MarksReminderRunDto } from '@/api/dto/marks';
import { MARKS_TEXTS, MARK_REMINDER_KINDS, shortDayText, type MarkReminderKind } from '@/domain/marks';
import { id } from '@/lib/ids';
import { noSchoolReason } from './attendanceService';
import type { MockDb, SchoolRecord } from './db';
import { awayOn, principalsOf } from './leaveService';
import {
  addDays,
  classOf,
  dayOf,
  marksSettingsOf,
  opensOf,
  ownerOf,
  rosterIndex,
  sheetLabel,
  sheetState,
  sheetsOfExam,
  tellPerson,
  timeOf,
  yearIsEditable,
  yearOfExam,
} from './marksCore';
import { logEvent } from './services';
import { coordinatorsCovering } from './syllabusProgressService';

/**
 * Reminders of marks entry (Flow 15b-1, MC23, MD14). One message per teacher per exam per day (not one per sheet), none when everything is submitted,
 * none to a teacher on approved leave; after the deadline the leaders in scope of the late classes and the Principal get one message a day with the
 * count. The log key (person, exam, kind, day) stops a second message the same day. Released by the first read after the reminder time and by "Run
 * reminders now" (D24); a day that is not a school day sends nothing.
 */

const emptySent = (): Record<MarkReminderKind, number> => Object.fromEntries(MARK_REMINDER_KINDS.map((k) => [k, 0])) as Record<MarkReminderKind, number>;

const nameList = (labels: string[]): string => (labels.length <= 3 ? labels.join(', ') : `${labels.slice(0, 3).join(', ')} and ${labels.length - 3} more`);

interface Pending {
  label: string;
  deadline: string;
  classId: string;
  personId: string | null;
}

/** Sends what is due today. `force` skips the reminder time (the manual run); a day without school still sends nothing. */
function send(db: MockDb, school: SchoolRecord, now: number, force: boolean): MarksReminderRunDto {
  const today = dayOf(now);
  const out: MarksReminderRunDto = { at: now, holiday: false, sent: emptySent(), pendingSheets: 0, message: MARKS_TEXTS.remindersNone };
  const exams = db.exams.filter((e) => e.schoolId === school.id && opensOf(db, e.id).length > 0 && e.stage !== 'locked' && e.stage !== 'published' && yearIsEditable(db, e));
  if (exams.length === 0) return out;
  if (!force && timeOf(now) < marksSettingsOf(db, school.id).reminderTime) return out;
  const year = yearOfExam(db, exams[0] as never);
  if (year && noSchoolReason(db, year, today)) {
    out.holiday = true;
    out.message = MARKS_TEXTS.remindersHoliday;
    return out;
  }
  const away = awayOn(db, school.id, today);
  const principals = principalsOf(db, school.id, today);
  const idx = new Map<string, ReturnType<typeof rosterIndex>>();
  const already = (personId: string, examId: string, kind: MarkReminderKind): boolean => db.markReminders.some((r) => r.personId === personId && r.examId === examId && r.kind === kind && r.day === today);
  const log = (personId: string, examId: string, kind: MarkReminderKind, text: string, sheets: number): void => {
    db.markReminders.push({ id: id('mkr'), schoolId: school.id, examId, kind, personId, day: today, at: now, sheets });
    tellPerson(db, personId, text);
    out.sent[kind] += 1;
  };
  for (const e of exams) {
    if (!idx.has(e.yearId)) idx.set(e.yearId, rosterIndex(db, e.yearId));
    const opens = opensOf(db, e.id);
    const pending: Pending[] = [];
    for (const s of sheetsOfExam(db, e.id)) {
      const open = opens.find((o) => o.classId === s.classId);
      if (!open) continue;
      if (sheetState(db, e, s, idx.get(e.yearId) as never, today).done) continue;
      pending.push({ label: sheetLabel(db, s), deadline: open.deadline, classId: s.classId, personId: ownerOf(db, s, today).personId });
    }
    out.pendingSheets += pending.length;
    const byTeacher = new Map<string, Pending[]>();
    for (const p of pending) {
      if (!p.personId || away.has(p.personId)) continue;
      const list = byTeacher.get(p.personId);
      if (list) list.push(p);
      else byTeacher.set(p.personId, [p]);
    }
    const tomorrow = addDays(today, 1);
    for (const [personId, list] of byTeacher) {
      const kind: MarkReminderKind = list.every((p) => p.deadline === tomorrow) ? 'deadline_tomorrow' : 'daily';
      if (already(personId, e.id, kind)) continue;
      const earliest = list.map((p) => p.deadline).sort()[0] as string;
      const text =
        list.length === 1
          ? kind === 'deadline_tomorrow'
            ? MARKS_TEXTS.notifyTomorrow(e.name, (list[0] as Pending).label)
            : MARKS_TEXTS.notifyDaily(e.name, (list[0] as Pending).label, shortDayText(earliest))
          : kind === 'deadline_tomorrow'
            ? MARKS_TEXTS.notifyTomorrowMany(e.name, list.length, nameList(list.map((p) => p.label)))
            : MARKS_TEXTS.notifyDailyMany(e.name, list.length, nameList(list.map((p) => p.label)), shortDayText(earliest));
      log(personId, e.id, kind, text, list.length);
    }
    const late = pending.filter((p) => today > p.deadline);
    if (late.length > 0) {
      const counts = new Map<string, number>();
      for (const p of late) {
        const cls = classOf(db, p.classId);
        if (!cls) continue;
        for (const pid of coordinatorsCovering(db, school.id, cls, today)) counts.set(pid, (counts.get(pid) ?? 0) + 1);
      }
      for (const pid of principals) counts.set(pid, late.length);
      for (const [personId, n] of counts) {
        if (already(personId, e.id, 'pending_list')) continue;
        log(personId, e.id, 'pending_list', MARKS_TEXTS.notifyPendingList(e.name, n), n);
      }
    }
  }
  const total = Object.values(out.sent).reduce((a, b) => a + b, 0);
  out.message = total > 0 ? MARKS_TEXTS.remindersSent(total) : MARKS_TEXTS.remindersNone;
  if (total > 0) logEvent('marks_reminders', `${total} reminders for ${today}`);
  return out;
}

/** Called at the start of the progress board, "My marks entry" and the Home figures: releases the day's reminders when their time has come (MC23). */
export function releaseMarksReminders(db: MockDb, schoolId: string, now: number): MarksReminderRunDto | null {
  const school = db.schools.find((s) => s.id === schoolId);
  if (!school || school.status === 'archived' || school.status === 'suspended') return null;
  return send(db, school, now, false);
}

/** "Run reminders now": the same, without waiting for the reminder time. */
export const runMarksRemindersNow = (db: MockDb, school: SchoolRecord, now: number): MarksReminderRunDto => send(db, school, now, true);
