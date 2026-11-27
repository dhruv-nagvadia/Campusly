import type { DiaryExportDto } from '@/api/dto/diary';
import type {
  FamiliesNotOpenedDto,
  FamilyNotOpenedRowDto,
  NoteGuardianHintDto,
  NotesOverviewDto,
  NotSeenDto,
  NotSeenRowDto,
  StudentNoteDto,
  StudentNotesDto,
} from '@/api/dto/diaryNotes';
import { monthLabel } from '@/domain/attendance';
import { classNumberOf } from '@/domain/diary';
import {
  acknowledgedPercent,
  behaviourPoints,
  CATEGORY_LABELS,
  isNotSeenLong,
  maskedMobile,
  NOTE_CATEGORIES,
  NOTE_PAGE_SIZE,
} from '@/domain/diaryNotes';
import { CLASS_LABELS, scopeLabel, type LeaderScope } from '@/domain/school';
import { guardiansOf } from './attendanceNotify';
import { classOf, currentYear, divisionsOfYear, labelOf } from './attendanceService';
import { dayOf } from './circularService';
import type { DivisionRecord, MockDb, NoteRecord } from './db';
import { isLeader, isTeacher, isTrustee, canSaveRules } from './diaryAccess';
import { canOpenLog } from './diaryBehaviour';
import { diaryRulesOf, Memo, nameOfStudent, type DiaryX } from './diaryHomeworkService';
import {
  CLOSED,
  HIDDEN_TEXT,
  NOT_YOUR_DIVISION,
  TRUSTEE_NO_NOTES,
  canExportNotes,
  canOpenCheck,
  canPhone,
  canSeeNote,
  pickableDivision,
  readsDivision,
  seesPoints,
  seesStudentNotes,
} from './diaryNotesAccess';
import { Calendar, currentDivisionOf, daysSinceSent, divisionById, firstAck, guardianById, istDay, requestNoOf, seenOf, studentOfNote } from './diaryNotesCore';
import { releaseReminders, staffReplies } from './diaryNotesService';
import { noteRow, requireNotesPage, rollOf, viewYear } from './diaryNotesViews';
import { forbidden, HttpError, notFound } from './http';
import { logEvent } from './services';
import { enrolmentOf } from './studentService';

/** Flow 14b-II class teacher lists (b11, b12), the overview (b13), the register export and the student page Notes tab (b18). */

const cell = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvOf = (header: string[], rows: (string | number | null)[][]): string => [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');

/* ---------- the two lists of the class teacher (b11) ---------- */

/** The division a class list is for: the one asked for (404 when unknown, 403 when not the caller's), else the first the caller may pick. */
function pickDivision(x: DiaryX, divisionId: string | undefined): { division: DivisionRecord; options: { id: string; label: string }[] } {
  const { db, school, acc } = x;
  requireNotesPage(acc);
  const year = currentYear(db, school.id);
  const all = year ? divisionsOfYear(db, school.id, year.id) : [];
  const options = all.filter((d) => pickableDivision(db, acc, d)).map((d) => ({ id: d.id, label: labelOf(db, d) }));
  if (options.length === 0) throw forbidden('NOT_ALLOWED', 'Only the class teacher opens the lists of the class.');
  let division: DivisionRecord | undefined;
  if (divisionId) {
    division = divisionById(db, divisionId);
    if (!division || division.schoolId !== school.id) throw notFound('This division was not found.');
    if (!options.some((o) => o.id === division?.id)) throw forbidden('NOT_ALLOWED', NOT_YOUR_DIVISION);
  } else {
    const own = isTeacher(acc) ? [...acc.ownDivisions.keys()][0] : undefined;
    division = divisionById(db, own ?? (options[0] as { id: string }).id);
  }
  if (!division) throw notFound('This division was not found.');
  return { division, options };
}

function hintsOf(db: MockDb, guardians: readonly { id: string }[]): NoteGuardianHintDto[] {
  return guardians
    .map((g) => guardianById(db, g.id))
    .filter((g): g is NonNullable<typeof g> => !!g && !g.notesBlocked && g.mobile !== '')
    .map((g) => ({ guardianId: g.id, name: g.name, relation: g.relation, maskedMobile: maskedMobile(g.mobile) }));
}

export function notSeenDto(x: DiaryX, divisionId: string | undefined): NotSeenDto {
  const { db, school, acc } = x;
  const { division, options } = pickDivision(x, divisionId);
  const year = currentYear(db, school.id);
  const rules = diaryRulesOf(db, school.id);
  // the mock has no clock: the one reminder is released when the list is opened (R30)
  if (year) releaseReminders(db, school, x.now, x.today, division.id);
  const cal = new Calendar(db, year, x.today);
  const items: NotSeenRowDto[] = [];
  for (const n of db.notes) {
    if (!year || n.schoolId !== school.id || n.yearId !== year.id || n.status !== 'sent') continue;
    const current = currentDivisionOf(db, n);
    if (n.divisionId !== division.id && current?.id !== division.id) continue;
    const days = daysSinceSent(n, cal);
    if (!isNotSeenLong(seenOf(n), days, rules.notSeenDays) || days === null) continue;
    const st = studentOfNote(db, n);
    items.push({
      noteId: n.id,
      studentId: n.studentId,
      studentName: st ? nameOfStudent(st) : '',
      roll: rollOf(db, n),
      category: n.category,
      writerName: n.writerName,
      sentAt: n.sentAt ?? n.createdAt,
      daysSince: days,
      guardians: hintsOf(db, n.recipients.map((r) => ({ id: r.guardianId }))),
      reminderSent: n.reminderSent === true,
    });
  }
  items.sort((a, b) => b.daysSince - a.daysSince || (a.roll ?? 1e9) - (b.roll ?? 1e9));
  return {
    divisionId: division.id,
    divisionLabel: labelOf(db, division),
    days: rules.notSeenDays,
    divisions: options,
    items,
    total: items.length,
    can: { phone: !!year && canPhone(db, acc, division, x.today) },
    readOnlyReason: year ? null : CLOSED,
  };
}

export function familiesNotOpenedDto(x: DiaryX, divisionId: string | undefined): FamiliesNotOpenedDto {
  const { db, school } = x;
  const { division, options } = pickDivision(x, divisionId);
  const year = currentYear(db, school.id);
  const rules = diaryRulesOf(db, school.id);
  const cal = new Calendar(db, year, x.today);
  const items: FamilyNotOpenedRowDto[] = [];
  for (const r of new Memo(db).roll(division, x.today)) {
    const visit = db.diaryVisits.find((v) => v.studentId === r.student.id);
    const days = visit ? cal.since(istDay(visit.at)) : null;
    if (visit && days !== null && days < rules.notSeenDays) continue;
    items.push({
      studentId: r.student.id,
      studentName: nameOfStudent(r.student),
      roll: r.roll,
      lastOpenedAt: visit ? visit.at : null,
      daysSince: days,
      guardians: hintsOf(db, guardiansOf(db, r.student)),
    });
  }
  items.sort((a, b) => (a.lastOpenedAt ?? -1) - (b.lastOpenedAt ?? -1) || (a.roll ?? 1e9) - (b.roll ?? 1e9));
  return { divisionId: division.id, divisionLabel: labelOf(db, division), days: rules.notSeenDays, divisions: options, items, total: items.length, readOnlyReason: year ? null : CLOSED };
}

/* ---------- overview (b13) ---------- */

export interface OverviewQuery {
  month?: string | undefined;
  classId?: string | undefined;
  category?: string | undefined;
  status?: string | undefined;
  page?: string | undefined;
}

/** The divisions of the current year the caller reads: a leader's scope, the office everywhere. */
function scopeDivisions(x: DiaryX, classId?: string): DivisionRecord[] {
  const { db, school, acc } = x;
  const year = currentYear(db, school.id);
  if (!year) return [];
  return divisionsOfYear(db, school.id, year.id).filter((d) => (!classId || d.classId === classId) && readsDivision(db, acc, d));
}

function checkMonth(month: string | undefined, today: string): string {
  const m = month || today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a month.', { fields: { month: 'Choose a month.' } });
  return m;
}

const STATUS_TEXT = { awaiting: 'Awaiting approval', sent: 'Sent', returned: 'Returned', withdrawn: 'Withdrawn' } as const;
const monthOfNote = (n: NoteRecord): string => istDay(n.sentAt ?? n.createdAt).slice(0, 7);

/** Notes of the scope written in the month: Sent and Withdrawn count as Sent, Awaiting and Returned are listed by their own date. */
function overviewNotes(x: DiaryX, month: string, classId: string | undefined): NoteRecord[] {
  const { db, school } = x;
  const ids = new Set(scopeDivisions(x, classId).map((d) => d.id));
  return db.notes.filter((n) => n.schoolId === school.id && ids.has(n.divisionId) && monthOfNote(n) === month);
}

export function overviewDto(x: DiaryX, q: OverviewQuery): NotesOverviewDto {
  const { db, school, acc } = x;
  requireNotesPage(acc);
  if (isTeacher(acc)) throw forbidden('NOT_ALLOWED', 'Your role cannot open the notes overview.');
  const month = checkMonth(q.month, x.today);
  const rules = diaryRulesOf(db, school.id);
  const year = currentYear(db, school.id);
  const cal = new Calendar(db, year, x.today);
  const inMonth = overviewNotes(x, month, q.classId);
  const counted = inMonth.filter((n) => n.status === 'sent' || n.status === 'withdrawn');
  const sent = counted.filter((n) => n.status === 'sent');
  const acked = sent.filter((n) => n.acks.some((a) => a.source !== 'phone')).length;
  const ids = new Set(scopeDivisions(x, q.classId).map((d) => d.id));
  const waiting = db.notes.filter((n) => n.schoolId === school.id && n.status === 'awaiting' && ids.has(n.divisionId)).length;
  const list = inMonth
    .filter((n) => (!q.category || n.category === q.category) && (!q.status || n.status === q.status))
    .sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt) || b.seq - a.seq);
  const page = Math.max(1, Number(q.page) || 1);
  const classes = [...new Map(scopeDivisions(x).map((d) => [d.classId, classOf(db, d)?.key])).entries()]
    .filter((e): e is [string, NonNullable<(typeof e)[1]>] => !!e[1])
    .map(([id, key]) => ({ id, label: CLASS_LABELS[key], n: classNumberOf(key) }))
    .sort((a, b) => a.n - b.n)
    .map(({ id, label }) => ({ id, label }));
  return {
    month,
    monthLabel: monthLabel(month),
    tiles: {
      notesThisMonth: counted.length,
      appreciation: counted.filter((n) => n.category === 'appreciation').length,
      behaviour: counted.filter((n) => n.category === 'behaviour').length,
      acknowledgedPercent: acknowledgedPercent(acked, sent.length),
      notSeen: sent.filter((n) => isNotSeenLong(seenOf(n), daysSinceSent(n, cal), rules.notSeenDays)).length,
      waitingForApproval: waiting,
    },
    categories: NOTE_CATEGORIES.map((c) => ({ category: c, count: counted.filter((n) => n.category === c).length })),
    items: list.slice((page - 1) * NOTE_PAGE_SIZE, page * NOTE_PAGE_SIZE).map((n) => noteRow(x, n, cal)),
    total: list.length,
    page,
    pageSize: NOTE_PAGE_SIZE,
    classes,
    scopeLine: isLeader(acc) ? `Your scope: ${scopeLabel(acc.scope as LeaderScope)}` : null,
    can: { export: canExportNotes(acc), openRules: canSaveRules(acc), check: canOpenCheck(acc), behaviour: canOpenLog(x) },
    readOnlyReason: canExportNotes(acc) ? null : 'You can read the overview but not download it.',
  };
}

/** The notes register: no note text in the file (BR-30-04, Q9). */
export function registerCsv(x: DiaryX, q: OverviewQuery): DiaryExportDto {
  const { db, acc } = x;
  if (!canExportNotes(acc)) throw forbidden('NOT_ALLOWED', isTrustee(acc) ? TRUSTEE_NO_NOTES : 'Only the Principal and the leaders in scope can download the notes register.');
  const month = checkMonth(q.month, x.today);
  const cal = new Calendar(db, currentYear(db, x.school.id), x.today);
  const list = overviewNotes(x, month, q.classId)
    .filter((n) => (!q.category || n.category === q.category) && (!q.status || n.status === q.status))
    .sort((a, b) => (a.sentAt ?? a.createdAt) - (b.sentAt ?? b.createdAt) || a.seq - b.seq);
  const seenText = (n: NoteRecord): string => {
    const s = seenOf(n);
    return s === 'seen' ? 'Seen' : s === 'phone' ? 'Informed by phone' : s === 'undelivered' ? 'Could not deliver' : s === 'not_seen' ? 'Not seen' : '';
  };
  const rows = list.map((n) => {
    const st = studentOfNote(db, n);
    const d = divisionById(db, n.divisionId);
    const days = daysSinceSent(n, cal);
    return [dayOf(n.sentAt ?? n.createdAt), st ? nameOfStudent(st) : '', d ? labelOf(db, d) : '', n.writerName, CATEGORY_LABELS[n.category], STATUS_TEXT[n.status], seenText(n), days === null ? '' : days];
  });
  logEvent('notes_register_exported', `${month} by ${x.person.name}`, x.person.id);
  return { fileName: `notes-register-${month}.csv`, csv: csvOf(['Date', 'Student', 'Class', 'Teacher', 'Category', 'Status', 'Seen', 'Days since sent'], rows) };
}

/* ---------- the student page: Notes tab (b18) ---------- */

export function studentNotesDto(x: DiaryX, studentId: string, yearId: string | undefined): StudentNotesDto {
  const { db, school, acc } = x;
  const st = db.students.find((s) => s.id === studentId && s.schoolId === school.id);
  if (!st) throw notFound('This student was not found.');
  const years = db.academicYears.filter((y) => y.schoolId === school.id).sort((a, b) => (a.start < b.start ? 1 : -1));
  const year = yearId ? years.find((y) => y.id === yearId) : viewYear(db, school.id);
  if (!year) throw notFound('This academic year was not found.');
  const en = enrolmentOf(db, st.id, year.id);
  const division = en?.divisionId ? divisionById(db, en.divisionId) : undefined;
  const closed = year.status !== 'current';
  const head = {
    studentId: st.id,
    studentName: nameOfStudent(st),
    divisionLabel: division ? labelOf(db, division) : null,
    yearId: year.id,
    yearName: year.name,
    closed,
    years: years.map((y) => ({ id: y.id, name: y.name, current: y.status === 'current' })),
  };
  const writerOfAny = db.notes.some((n) => n.studentId === st.id && n.yearId === year.id && n.writerPersonId === x.person.id);
  const visible = !isTrustee(acc) && (seesStudentNotes(db, acc, division) || writerOfAny);
  if (!visible) return { ...head, visible: false, hiddenText: HIDDEN_TEXT, count: 0, byCategory: [], items: [], behaviourPoints: null, readOnlyReason: closed ? CLOSED : null };
  const notes = db.notes
    .filter((n) => n.schoolId === school.id && n.yearId === year.id && n.studentId === st.id && (seesStudentNotes(db, acc, division) || canSeeNote(db, acc, n, currentDivisionOf(db, n))))
    .sort((a, b) => (b.sentAt ?? b.createdAt) - (a.sentAt ?? a.createdAt) || b.seq - a.seq);
  const items: StudentNoteDto[] = notes.map((n) => {
    const ack = firstAck(n);
    return {
      id: n.id,
      category: n.category,
      status: n.status,
      language: n.language,
      text: n.text,
      voice: n.voice,
      writer: { id: n.writerPersonId, name: n.writerName },
      createdAt: n.createdAt,
      sentAt: n.sentAt,
      seen: seenOf(n),
      seenBy: ack ? (guardianById(db, ack.guardianId)?.name ?? null) : null,
      seenAt: ack ? ack.at : null,
      withdrawnReason: n.withdrawnReason ?? null,
      withdrawnBy: n.withdrawnBy ?? null,
      replies: staffReplies(db, n, x.now).map((r) => ({ id: r.id, side: r.side, name: r.name, text: r.text, sentAt: r.sentAt, heldForQuietHours: false })),
      requestNo: requestNoOf(db, n),
    };
  });
  const points = seesPoints(db, acc, division) && diaryRulesOf(db, school.id).behaviourLogOn ? behaviourPoints(notes) : null;
  return {
    ...head,
    visible: true,
    hiddenText: null,
    count: items.length,
    byCategory: NOTE_CATEGORIES.map((c) => ({ category: c, count: items.filter((i) => i.category === c).length })),
    items,
    behaviourPoints: points,
    readOnlyReason: closed ? CLOSED : null,
  };
}

