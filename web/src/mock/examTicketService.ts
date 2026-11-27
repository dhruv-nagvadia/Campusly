import type {
  HallTicketCheckDto,
  HallTicketClassDto,
  HallTicketDto,
  HallTicketGenerateInputDto,
  HallTicketGenerateResultDto,
  HallTicketLogInputDto,
  HallTicketLookupDto,
  HallTicketRowDto,
  HallTicketsDto,
} from '@/api/dto/examSheet';
import type { ExportResultDto } from '@/api/dto/syllabusProgress';
import { EXAM_TEXTS } from '@/domain/exams';
import { csvOf, dayShort, DS_TEXTS, MISSING_CSV_HEADER, ticketChangedMessage, ticketMissing, ticketReadyMessage, TICKET_LOG_MAX } from '@/domain/examSchedule';
import { classIndex } from '@/domain/school';
import { fullName } from '@/domain/students';
import { id } from '@/lib/ids';
import type { ClassRecord, EnrolmentRecord, ExamRecord, HallTicketRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { audit, classLabel, classesOfYear, dayOf, fail, needGroupWrite, needNoLock, needYearOpen, settingsOf, type ExamX } from './examCore';
import { notifyClasses } from './examNotify';
import { byDate, classById, divisionName, enrolledIn, ownDivisionIds, papersOfClass, sheetOf, yearOfExam } from './examSheetCore';
import { examOrThrow, visibleClassIds } from './examViews';
import { tokenOf } from './communicationDelivery';
import { finalSeatsOf } from './examSeatTexts';
import { logEvent } from './services';
import { forbidden, notFound } from './http';

/**
 * Hall tickets (Flow 15a-2, R27 to R29, R33, R34): one per active student of a class whose date sheet is Sent; a roll number is needed; a change of the
 * date sheet replaces the tickets of the class by a new version (the version of the date sheet); the code checks on a public page without a name.
 * Never held for fees (R28, D9). The content of a ticket is read from the current date sheet at every read.
 */

export const ticketsOfExam = (db: MockDb, examId: string): HallTicketRecord[] => db.hallTickets.filter((t) => t.examId === examId);
export const currentTicket = (db: MockDb, examId: string, studentId: string): HallTicketRecord | undefined => db.hallTickets.find((t) => t.examId === examId && t.studentId === studentId && t.status === 'current');

/* ---------- who may see tickets ---------- */

export interface TicketScope {
  /** The classes the caller may see tickets of. */
  classIds: string[];
  /** For a class teacher: the divisions whose rows are shown; null: every division. */
  divisions: Map<string, Set<string>> | null;
  generate: boolean;
}

export function ticketScope(x: ExamX, e: ExamRecord): TicketScope {
  if (x.acc.kind === 'trustee') throw forbidden('NOT_ALLOWED', EXAM_TEXTS.denied);
  const y = yearOfExam(x.db, e);
  const writeOk = x.acc.write && (x.acc.scope === 'all' || x.acc.scope.includes(e.groupId)) && !x.lock && !!y && (y.status !== 'closed' || !!y.reopen);
  if (x.acc.kind === 'teacher') {
    const div = new Map<string, Set<string>>();
    if (x.acc.staffId) for (const cid of visibleClassIds(x, e)) {
      const own = ownDivisionIds(x.db, cid, x.acc.staffId, x.today);
      if (own.length > 0) div.set(cid, new Set(own));
    }
    if (div.size === 0) throw forbidden('NOT_ALLOWED', 'Only the class teacher sees the hall tickets of the division.');
    return { classIds: [...div.keys()], divisions: div, generate: false };
  }
  return { classIds: e.classIds, divisions: null, generate: writeOk };
}

/* ---------- making tickets ---------- */

export function makeTicket(db: MockDb, e: ExamRecord, st: StudentRecord, en: EnrolmentRecord, version: number, now: number, by: string, seats?: Record<string, string>): HallTicketRecord {
  const t: HallTicketRecord = {
    id: id('hlt'),
    schoolId: e.schoolId,
    examId: e.id,
    studentId: st.id,
    enrolmentId: en.id,
    classId: en.classId,
    divisionId: en.divisionId ?? null,
    roll: en.roll ?? null,
    version,
    token: tokenOf(`${e.id}:${version}`, st.id),
    status: 'current',
    at: now,
    by,
    ...(seats && Object.keys(seats).length > 0 ? { seats } : {}),
    log: [],
  };
  db.hallTickets.push(t);
  return t;
}

/** A change of the date sheet of a class: every current ticket becomes Replaced and a new version is made (R33). Returns the number replaced. */
export function replaceTickets(db: MockDb, school: SchoolRecord, e: ExamRecord, classId: string, version: number, now: number, by: string): number {
  const current = db.hallTickets.filter((t) => t.examId === e.id && t.classId === classId && t.status === 'current');
  if (current.length === 0) return 0;
  const rows = new Map(enrolledIn(db, e, classId).map((r) => [r.st.id, r]));
  for (const t of current) {
    t.status = 'replaced';
    const r = rows.get(t.studentId);
    // SD7: the new version is the date sheet version, or one more than the old ticket when a seat change already raised it; the seats are carried over (15a-3)
    if (r && r.en.roll !== undefined) makeTicket(db, e, r.st, r.en, Math.max(version, t.version + 1), now, by, t.seats ? { ...t.seats } : undefined);
  }
  notifyClasses(db, school, e, [classId], { kind: 'ticket_changed', text: ticketChangedMessage(e.name), version, appOnly: true }, now);
  return current.length;
}

export function generateTickets(x: ExamX, examId: string | undefined, input: HallTicketGenerateInputDto): HallTicketGenerateResultDto {
  needNoLock(x);
  const { db, school } = x;
  const e = examOrThrow(x, examId);
  needGroupWrite(x, e.groupId);
  const y = yearOfExam(db, e);
  if (y) needYearOpen(y);
  if (y && y.status !== 'current') throw fail(409, 'YEAR_NOT_CURRENT', 'Hall tickets can be made only in the Current year.');
  const wanted = Array.isArray(input?.classIds) && input.classIds.length > 0 ? input.classIds : e.classIds;
  if (wanted.some((c) => !e.classIds.includes(c))) throw fail(400, 'VALIDATION_ERROR', 'Choose classes of this exam.', { classIds: 'Choose classes of this exam.' });
  const sentIds = wanted.filter((c) => sheetOf(db, e.id, c)?.status === 'sent');
  if (sentIds.length === 0 || (input?.classIds?.length && sentIds.length < input.classIds.length)) throw fail(409, 'DATE_SHEET_NOT_SENT', DS_TEXTS.hallNotSent);
  let created = 0;
  let existing = 0;
  let notReady = 0;
  let families = 0;
  for (const cid of sentIds) {
    const sheet = sheetOf(db, e.id, cid);
    let made = 0;
    for (const { st, en } of enrolledIn(db, e, cid)) {
      if (currentTicket(db, e.id, st.id)) {
        existing += 1;
        continue;
      }
      if (en.roll === undefined) {
        notReady += 1;
        continue;
      }
      makeTicket(db, e, st, en, sheet?.version ?? 1, x.now, x.person.name, finalSeatsOf(db, e, st.id));
      made += 1;
    }
    created += made;
    if (made > 0) families += notifyClasses(db, school, e, [cid], { kind: 'ticket', text: ticketReadyMessage(e.name), version: sheet?.version ?? 1, appOnly: true }, x.now).families;
  }
  audit(x, 'hall_tickets_generated', `${e.name}: ${created} made, ${existing} already there, ${notReady} without a roll number`);
  const parts = [created === 1 ? 'Made 1 hall ticket' : `Made ${created} hall tickets`];
  if (existing > 0) parts.push(`${existing} already existed`);
  if (notReady > 0) parts.push(`${notReady} ${notReady === 1 ? 'student has' : 'students have'} no roll number`);
  return { message: `${parts.join(', ')}.`, created, existing, notReady, families };
}

/* ---------- the list (a10) ---------- */

function rowOf(db: MockDb, e: ExamRecord, st: StudentRecord, en: EnrolmentRecord, showPhoto: boolean): HallTicketRowDto {
  const t = currentTicket(db, e.id, st.id);
  const miss = ticketMissing({ roll: en.roll, hasPhoto: !!st.photoName, showPhoto });
  return {
    ticketId: t?.id ?? null,
    studentId: st.id,
    name: fullName(st),
    admissionNo: st.admissionNo,
    divisionLabel: divisionName(db, en.divisionId),
    roll: en.roll ?? null,
    version: t?.version ?? null,
    status: t ? 'current' : 'none',
    missing: miss.map((m) => m.text),
    ready: !!t && en.roll !== undefined,
    generatedAt: t?.at ?? null,
  };
}

export function ticketsDto(x: ExamX, examId: string | undefined, classIdQ: string | undefined): HallTicketsDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  const scope = ticketScope(x, e);
  const y = yearOfExam(db, e);
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const showPhoto = settingsOf(db, x.school.id).hallTicketPhoto;
  const classes = scope.classIds
    .map((c) => classById(db, c))
    .filter((c): c is ClassRecord => !!c)
    .sort((a, b) => classIndex(a.key) - classIndex(b.key));
  const rowsOf = (c: ClassRecord) => enrolledIn(db, e, c.id).filter(({ en }) => !scope.divisions || (en.divisionId && scope.divisions.get(c.id)?.has(en.divisionId))).map(({ st, en }) => rowOf(db, e, st, en, showPhoto));
  const summaries: HallTicketClassDto[] = classes.map((c) => {
    const rows = rowsOf(c);
    return { classId: c.id, label: classLabel(c, all), sent: sheetOf(db, e.id, c.id)?.status === 'sent', students: rows.length, tickets: rows.filter((r) => r.status === 'current').length, missing: rows.filter((r) => r.missing.length > 0 || r.status === 'none').length };
  });
  const pick = (classIdQ ? summaries.find((c) => c.classId === classIdQ) : summaries.find((c) => c.sent) ?? summaries[0]) ?? null;
  if (!pick) throw notFound('This class was not found in the exam.');
  const pickClass = classes.find((c) => c.id === pick.classId) as ClassRecord;
  const rows = rowsOf(pickClass);
  const missingList = classes
    .filter((c) => sheetOf(db, e.id, c.id)?.status === 'sent')
    .flatMap((c) => rowsOf(c).filter((r) => r.missing.length > 0).map((r) => ({ studentId: r.studentId, name: r.name, admissionNo: r.admissionNo, classLabel: classLabel(c, all), missing: r.missing, ticketId: r.ticketId })));
  const sent = pick.sent;
  const canGen = scope.generate && !!y && y.status === 'current';
  return {
    exam: { id: e.id, name: e.name, yearName: y?.name ?? '' },
    classes: summaries,
    classId: pick.classId,
    classLabel: pick.label,
    rows,
    counts: { students: rows.length, tickets: rows.filter((r) => r.status === 'current').length, notMade: rows.filter((r) => r.status === 'none').length, missing: rows.filter((r) => r.missing.length > 0).length },
    missingList,
    notSentText: sent ? null : DS_TEXTS.hallNotSent,
    can: { generate: canGen && sent, print: true, lookup: true, exportList: x.acc.kind !== 'teacher' },
    readOnlyReason: scope.generate ? (y && y.status !== 'current' ? 'Hall tickets can be made only in the Current year.' : null) : x.acc.kind === 'teacher' ? 'Only the exam cell makes hall tickets.' : x.acc.kind === 'office' ? 'Only the exam cell makes hall tickets. You can print them.' : EXAM_TEXTS.roleRead,
  };
}

export function lookupTickets(x: ExamX, examId: string | undefined, q: string | undefined): HallTicketLookupDto {
  const { db } = x;
  const e = examOrThrow(x, examId);
  const scope = ticketScope(x, e);
  const needle = (q ?? '').trim().toLowerCase();
  if (needle.length < 2) return { matches: [] };
  const all = classesOfYear(db, e.schoolId, e.yearId);
  const matches: HallTicketLookupDto['matches'] = [];
  for (const cid of scope.classIds) {
    const c = all.find((v) => v.id === cid);
    if (!c) continue;
    for (const { st, en } of enrolledIn(db, e, cid)) {
      if (scope.divisions && !(en.divisionId && scope.divisions.get(cid)?.has(en.divisionId))) continue;
      if (!fullName(st).toLowerCase().includes(needle) && !st.admissionNo.toLowerCase().includes(needle)) continue;
      const t = currentTicket(db, e.id, st.id);
      const ready = !!t && en.roll !== undefined;
      matches.push({ studentId: st.id, name: fullName(st), admissionNo: st.admissionNo, classLabel: classLabel(c, all), ticketId: t?.id ?? null, ready, text: ready ? null : t ? DS_TEXTS.ticketNotReady : DS_TEXTS.ticketNone });
      if (matches.length >= 20) return { matches };
    }
  }
  return { matches };
}

/* ---------- one ticket (a11) ---------- */

export function buildTicket(db: MockDb, school: SchoolRecord, t: HallTicketRecord): HallTicketDto {
  const e = db.exams.find((v) => v.id === t.examId) as ExamRecord;
  const y = yearOfExam(db, e);
  const st = db.students.find((s) => s.id === t.studentId) as StudentRecord;
  const cls = classById(db, t.classId);
  const all = cls ? classesOfYear(db, e.schoolId, e.yearId) : [];
  const settings = settingsOf(db, school.id);
  const principal = db.leaders.find((l) => l.schoolId === school.id && l.role === 'principal' && !l.until);
  const en = db.enrolments.find((v) => v.id === t.enrolmentId);
  const papers = papersOfClass(e, t.classId).filter((p) => p.date).sort(byDate);
  const newer = db.hallTickets.find((v) => v.examId === t.examId && v.studentId === t.studentId && v.status === 'current');
  // 15a-3: the seat text of a Final plan replaces the room text of the paper; `seat` is the seat text of the next sitting
  const today = dayOf(Date.now());
  const nextSeat = papers.find((p) => (p.date as string) >= today && t.seats?.[p.id]);
  return {
    id: t.id,
    version: t.version,
    versionText: `Hall ticket version ${t.version}`,
    status: t.status,
    code: t.token,
    exam: { id: e.id, name: e.name, termName: y?.terms.find((x) => x.id === e.termId)?.name ?? '', yearName: y?.name ?? '' },
    school: { name: school.name, logoName: school.logoName || null, udise: school.udise, affiliationNo: school.affiliationNo },
    student: { name: fullName(st), admissionNo: st.admissionNo, roll: t.roll ?? en?.roll ?? null, classLabel: cls ? classLabel(cls, all) : '', divisionLabel: divisionName(db, t.divisionId), photoName: st.photoName ?? null },
    papers: papers.map((p) => ({
      subjectName: db.subjects.find((s) => s.id === p.subjectId)?.name ?? '',
      date: p.date as string,
      day: dayShort(p.date as string),
      start: p.start ?? '',
      end: p.end ?? '',
      reporting: p.reporting ?? '',
      room: t.seats?.[p.id] ?? (p.room || DS_TEXTS.roomDefault),
    })),
    seat: nextSeat ? (t.seats?.[nextSeat.id] ?? null) : null,
    instructions: settings.hallTicketInstructions,
    showPhoto: settings.hallTicketPhoto,
    showSignature: settings.hallTicketSignature,
    principalName: principal ? (db.people.find((p) => p.id === principal.personId)?.name ?? null) : null,
    generatedAt: t.at,
    replacedText: t.status === 'replaced' ? `Replaced by version ${newer?.version ?? t.version + 1}. Print the new one.` : null,
  };
}

export function ticketForStaff(x: ExamX, ticketId: string | undefined): HallTicketDto {
  const t = x.db.hallTickets.find((v) => v.id === ticketId && v.schoolId === x.school.id);
  if (!t) throw notFound('This hall ticket was not found.');
  const e = x.db.exams.find((v) => v.id === t.examId);
  if (!e) throw notFound('This hall ticket was not found.');
  const scope = ticketScope(x, e);
  const en = x.db.enrolments.find((v) => v.id === t.enrolmentId);
  if (!scope.classIds.includes(t.classId) || (scope.divisions && !(en?.divisionId && scope.divisions.get(t.classId)?.has(en.divisionId)))) throw notFound('This hall ticket was not found.');
  return buildTicket(x.db, x.school, t);
}

export function logTicketFor(db: MockDb, t: HallTicketRecord, by: string, role: 'staff' | 'parent' | 'student', input: HallTicketLogInputDto, now: number): void {
  const kind = input?.kind === 'download' || input?.kind === 'print' || input?.kind === 'preview' ? input.kind : 'preview';
  t.log.push({ at: now, by, role, kind });
  if (t.log.length > TICKET_LOG_MAX) t.log.splice(0, t.log.length - TICKET_LOG_MAX);
  if (kind !== 'preview') {
    const e = db.exams.find((v) => v.id === t.examId);
    const st = db.students.find((s) => s.id === t.studentId);
    logEvent(`hall_ticket_${kind}`, `${e?.name ?? ''} ticket v${t.version} of ${st ? fullName(st) : ''} by ${by} (${role})`);
  }
}

export function logTicketStaff(x: ExamX, ticketId: string | undefined, input: HallTicketLogInputDto): { ok: true } {
  ticketForStaff(x, ticketId);
  const t = x.db.hallTickets.find((v) => v.id === ticketId) as HallTicketRecord;
  logTicketFor(x.db, t, x.person.name, 'staff', input, x.now);
  return { ok: true };
}

/* ---------- the public check (R34) ---------- */

export function checkToken(db: MockDb, token: string): HallTicketCheckDto {
  const t = token.length === 24 ? db.hallTickets.find((v) => v.token === token) : undefined;
  const e = t && db.exams.find((v) => v.id === t.examId);
  if (!t || !e) return { valid: false, examName: null, classLabel: null, version: null, text: 'Not a valid hall ticket' };
  const cls = classById(db, t.classId);
  const label = cls ? classLabel(cls, classesOfYear(db, e.schoolId, e.yearId)) : '';
  if (t.status === 'replaced') return { valid: false, examName: e.name, classLabel: label, version: t.version, text: 'Replaced by a newer version' };
  return { valid: true, examName: e.name, classLabel: label, version: t.version, text: `Valid, version ${t.version}` };
}

/* ---------- CSV of missing details ---------- */

export function exportMissing(x: ExamX, examId: string | undefined): ExportResultDto {
  const d = ticketsDto(x, examId, undefined);
  const rows = d.missingList.map((m) => [m.classLabel, m.name, m.admissionNo, '', m.missing.join('; ')]);
  const e = examOrThrow(x, examId);
  audit(x, 'exam_datesheet_exported', `${e.name}, missing details, ${rows.length} rows`);
  return { fileName: `${e.name}-hall-tickets-missing-details.csv`.replace(/\s+/g, '-'), csv: csvOf(MISSING_CSV_HEADER, rows), message: `Exported ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}.` };
}

