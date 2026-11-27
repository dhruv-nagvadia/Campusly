import type {
  ConsentAnswer,
  ConsentGroup,
  ConsentPrintDto,
  FormCloseResultDto,
  FormDownloadDto,
  FormHistoryDto,
  FormResponseListDto,
  FormResponseRowDto,
  FormResultsDto,
  FormSummaryDto,
  PaperConsentInputDto,
  PaperConsentResultDto,
  PaperOptionsDto,
  ParentAnswerInputDto,
  ParentAnswerResultDto,
  ParentAnswerItemDto,
  ParentFormDto,
} from '@/api/dto/communicationForms';
import { CONSENT_OPTIONS } from '@/api/dto/communicationForms';
import { CLASS_LABELS, classIndex, type ClassKey } from '@/domain/school';
import {
  answerTextOf,
  changeNote,
  checkReceivedOn,
  checkScan,
  closedTextOf,
  closeMessage,
  CONSENT_GROUP_LABELS,
  consentGroupOf,
  csvLine,
  dateTimeText,
  dayOfMoment,
  formClosedAt,
  FORM_MSG,
  guardianLabel,
  isConsentAnswer,
  isFormClosed,
  paperMessage,
  paperUntil,
  pickOption,
  pollPercent,
  respondedText,
} from '@/domain/communicationForms';
import { TRUSTEE_READ } from './circularAccess';
import { recordRead, type CirX } from './circularService';
import { studentLabels } from './circularViews';
import type { CircularRecord, EnrolmentRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { canCloseForm, canRecordPaperRole } from './formAccess';
import { formChildren, latestOf, putAnswer, respondedOf, responseOf, responsesOf, totalOf } from './formCore';
import { forbidden, HttpError, badRequest, notFound } from './http';
import { logEvent } from './services';
import { divisionLabelOf } from './studentRules';

/**
 * Flow 14a-2 server rules of polls and consent forms (R27 to R29, R44, section 20): the answers of a family (poll) or a child (consent form),
 * results and lists for the sender, closing, paper slips recorded by the office, the CSV and the printable consent list, and the parent's
 * answer. The form part of a circular and the answer tables are handled in `formCore.ts`. No mobile number leaves this file: the stored
 * answer keeps the guardian's mobile for the school, and no DTO or CSV here has one.
 */

const PAGE = 25;
const PAPER_LIST = 20;

/* ---------- the circular as a form ---------- */

export type FormCircular = CircularRecord & { form: NonNullable<CircularRecord['form']>; kind: 'poll' | 'consent' };

/** 400 `NOT_A_FORM` for a plain circular (and for a form that never went out: it has no answers yet). */
export function formOf(c: CircularRecord): FormCircular {
  if (c.kind === 'circular' || !c.form) throw badRequest('NOT_A_FORM', FORM_MSG.notForm);
  return c as FormCircular;
}

/** The results of a form are read once it has gone out (a Withdrawn form keeps its answers). */
export function sentForm(c: CircularRecord): FormCircular {
  const f = formOf(c);
  if (c.status !== 'sent' && c.status !== 'withdrawn') throw notFound('This form has no answers yet.');
  return f;
}

function yearOpen(db: MockDb, c: CircularRecord): void {
  if (db.academicYears.find((y) => y.id === c.yearId)?.status !== 'current') throw new HttpError(409, 'YEAR_NOT_CURRENT', 'This academic year is closed.');
}

/* ---------- children and rows ---------- */

const fullName = (st: StudentRecord): string => `${st.firstName} ${st.lastName}`;

function enrolmentOf(db: MockDb, studentId: string, yearId: string): EnrolmentRecord | undefined {
  const all = db.enrolments.filter((e) => e.studentId === studentId && e.yearId === yearId);
  return all.find((e) => e.status === 'active' || e.status === 'detained') ?? all[all.length - 1];
}

interface Place {
  /** "5-A", or the class when there is no division. */
  label: string;
  divisionId: string | null;
  roll: number | null;
  order: string;
}

function placeOf(db: MockDb, st: StudentRecord, yearId: string): Place {
  const en = enrolmentOf(db, st.id, yearId);
  const cls = db.classes.find((c) => c.id === en?.classId);
  const div = en?.divisionId ? db.divisions.find((d) => d.id === en.divisionId) : undefined;
  const label = (en?.divisionId ? divisionLabelOf(db, en.divisionId) : null) ?? (cls ? CLASS_LABELS[cls.key as ClassKey] : '');
  const roll = en?.roll ?? null;
  return { label, divisionId: div?.id ?? null, roll, order: `${String(cls ? classIndex(cls.key) : 99).padStart(2, '0')}|${div?.name ?? ''}|${String(roll ?? 9999).padStart(4, '0')}|${st.admissionNo}` };
}

interface Row {
  dto: FormResponseRowDto;
  order: string;
  divisionId: string | null;
  /** Lower case text the search looks in. */
  hay: string;
}

function rowOf(db: MockDb, school: SchoolRecord, c: FormCircular, key: string): Row | undefined {
  const rec = responseOf(db, c, key);
  const last = latestOf(rec);
  const consent = c.kind === 'consent';
  let st: StudentRecord | undefined;
  let familyId: string;
  if (consent) {
    st = db.students.find((s) => s.id === key);
    if (!st) return undefined;
    familyId = st.familyId;
  } else {
    familyId = key;
    st = db.students.filter((s) => s.schoolId === school.id && s.familyId === key).sort((a, b) => a.admissionNo.localeCompare(b.admissionNo))[0];
  }
  const place = st ? placeOf(db, st, c.yearId) : { label: '', divisionId: null, roll: null, order: '99' };
  const label = consent ? (st ? fullName(st) : '') : studentLabels(db, school, c.yearId, familyId);
  const answerText = last ? answerTextOf(c.kind, last.answer) : null;
  const dto: FormResponseRowDto = {
    key,
    familyId,
    studentId: consent ? key : null,
    studentLabel: label,
    divisionLabel: consent ? place.label : null,
    rollNo: consent && place.roll !== null ? String(place.roll) : null,
    state: last ? 'answered' : 'no_answer',
    group: consent ? consentGroupOf(last?.answer ?? null) : null,
    answerText,
    answer: consent && last && isConsentAnswer(last.answer) ? last.answer : null,
    by: last ? { name: last.guardianName, relation: last.relation } : null,
    at: last?.at ?? null,
    source: last?.source ?? null,
    scanName: last?.scanName ?? null,
    recordedBy: last?.recordedBy ?? null,
    changes: rec ? Math.max(rec.history.length - 1, 0) : 0,
  };
  return { dto, order: `${place.order}|${key}`, divisionId: place.divisionId, hay: `${label} ${last?.guardianName ?? ''} ${consent ? place.label : ''} ${dto.rollNo ?? ''}`.toLowerCase() };
}

/** Every row of the form, in class, division and roll order: one per family (poll) or per child (consent form). */
export function rowsOf(db: MockDb, school: SchoolRecord, c: FormCircular): Row[] {
  const keys = c.kind === 'consent' ? c.form.studentIds : c.familyIds;
  return keys.map((k) => rowOf(db, school, c, k)).filter((r): r is Row => !!r).sort((a, b) => a.order.localeCompare(b.order));
}

/* ---------- results (a14) ---------- */

export function summaryDto(db: MockDb, c: FormCircular, now: number): FormSummaryDto {
  const closedAt = formClosedAt(c.form, now);
  const responded = respondedOf(db, c);
  const total = totalOf(c);
  const latest = responsesOf(db, c.id).map((r) => latestOf(r)?.answer);
  const consent = c.kind === 'consent';
  return {
    kind: c.kind,
    status: closedAt === null ? 'open' : 'closed',
    closesOn: c.form.closesOn,
    closedAt,
    closedBy: c.form.closedAt !== null ? c.form.closedBy : null,
    paperUntil: paperUntil(c.form),
    total,
    responded,
    respondedText: respondedText(c.kind, responded, total),
    options: consent ? [] : c.form.options.map((text) => {
      const count = latest.filter((a) => a === text).length;
      return { text, count, percent: pollPercent(count, responded) };
    }),
    groups: consent ? { consent: latest.filter((a) => a === 'consent').length, noConsent: latest.filter((a) => a === 'no_consent').length, noAnswer: Math.max(total - responded, 0) } : null,
  };
}

/** The office, the sender and a leader in scope may see the form; the page says why something is off (disabled with a reason). */
export function resultsDto(x: CirX, c: FormCircular, lockMessage: string | null): FormResultsDto {
  const { db, acc, now } = x;
  const closed = isFormClosed(c.form, now);
  const withdrawn = c.status === 'withdrawn';
  const trust = acc.kind === 'trust';
  const summary = summaryDto(db, c, now);
  const roleClose = canCloseForm(db, acc, c);
  const closeReason = trust ? TRUSTEE_READ : !roleClose ? FORM_MSG.closeRole : withdrawn ? FORM_MSG.withdrawn : closed ? FORM_MSG.alreadyClosed : lockMessage;
  const paperOver = x.today > summary.paperUntil;
  const paperReason = c.kind === 'poll' ? FORM_MSG.pollNoPaper : trust ? TRUSTEE_READ : !canRecordPaperRole(acc, c) ? FORM_MSG.paperRole : withdrawn ? FORM_MSG.withdrawn : paperOver ? FORM_MSG.windowOver : lockMessage;
  return {
    circularId: c.id,
    number: c.number,
    title: c.title,
    kind: c.kind,
    circularStatus: c.status,
    audienceLabel: c.audienceLabel,
    summary,
    can: { close: closeReason === null, recordPaper: paperReason === null, download: true, print: c.kind === 'consent' },
    closeReason,
    paperReason,
    readOnlyReason: trust ? TRUSTEE_READ : (lockMessage ?? (withdrawn ? 'This circular was withdrawn. The answers stay on record.' : null)),
  };
}

export interface ListQuery {
  state?: string;
  option?: string;
  divisionId?: string;
  q?: string;
  page?: string;
}

export function responsesDto(x: CirX, c: FormCircular, q: ListQuery): FormResponseListDto {
  const rows = rowsOf(x.db, x.school, c);
  const consent = c.kind === 'consent';
  const valid = consent ? ['answered', 'no_answer', 'consent', 'no_consent'] : ['answered', 'no_answer'];
  if (q.state && !valid.includes(q.state)) throw badRequest('VALIDATION_ERROR', 'Choose a filter that fits this form.', { state: 'Choose a filter that fits this form.' });
  const text = (q.q ?? '').trim().toLowerCase();
  const picked = rows.filter((r) => {
    const d = r.dto;
    if (q.state === 'answered' && d.state !== 'answered') return false;
    if (q.state === 'no_answer' && d.state !== 'no_answer') return false;
    if (q.state === 'consent' && d.group !== 'consent') return false;
    if (q.state === 'no_consent' && d.group !== 'no_consent') return false;
    if (q.option && !consent && d.answerText?.toLowerCase() !== q.option.trim().toLowerCase()) return false;
    if (q.divisionId && consent && r.divisionId !== q.divisionId) return false;
    return !text || r.hay.includes(text);
  });
  const page = Math.max(1, Number.parseInt(q.page ?? '1', 10) || 1);
  return {
    items: picked.slice((page - 1) * PAGE, page * PAGE).map((r) => r.dto),
    total: picked.length,
    page,
    pageSize: PAGE,
    counts: {
      all: rows.length,
      answered: rows.filter((r) => r.dto.state === 'answered').length,
      noAnswer: rows.filter((r) => r.dto.state === 'no_answer').length,
      consent: rows.filter((r) => r.dto.group === 'consent').length,
      noConsent: rows.filter((r) => r.dto.group === 'no_consent').length,
    },
  };
}

export function historyDto(x: CirX, c: FormCircular, key: string): FormHistoryDto {
  const row = (c.kind === 'consent' ? c.form.studentIds : c.familyIds).includes(key) ? rowOf(x.db, x.school, c, key) : undefined;
  if (!row) throw notFound('This row was not found.');
  const rec = responseOf(x.db, c, key);
  const items = [...(rec?.history ?? [])].reverse().map((e, i) => ({
    at: e.at,
    answerText: answerTextOf(c.kind, e.answer),
    by: { name: e.guardianName, relation: e.relation },
    source: e.source,
    receivedOn: e.receivedOn ?? null,
    scanName: e.scanName ?? null,
    recordedBy: e.recordedBy ?? null,
    current: i === 0,
  }));
  return { title: c.title, studentLabel: row.dto.divisionLabel ? `${row.dto.studentLabel}, ${row.dto.divisionLabel}` : row.dto.studentLabel, items };
}

/* ---------- downloads and print (logged, no mobile numbers) ---------- */

export function downloadCsv(x: CirX, c: FormCircular, part: unknown): FormDownloadDto {
  if (part !== 'all' && part !== 'answers' && part !== 'no_answer') throw badRequest('VALIDATION_ERROR', 'Choose which part to download.', { part: 'Choose which part to download.' });
  const consent = c.kind === 'consent';
  const rows = rowsOf(x.db, x.school, c).filter((r) => part === 'all' || (part === 'answers' ? r.dto.state === 'answered' : r.dto.state === 'no_answer'));
  const lines = [csvLine(consent ? ['Class', 'Roll', 'Student', 'Group', 'Answered by', 'Relation', 'Answered on', 'Source', 'Slip file'] : ['Students', 'Answer', 'Answered by', 'Relation', 'Answered on', 'Source', 'Slip file'])];
  for (const { dto: d } of rows) {
    const who = [d.by?.name ?? '', d.by?.relation ?? '', d.at ? dateTimeText(d.at) : '', d.source === 'office' ? 'Recorded by office' : d.source === 'app' ? 'App' : '', d.scanName ?? ''];
    lines.push(csvLine(consent ? [d.divisionLabel ?? '', d.rollNo ?? '', d.studentLabel, CONSENT_GROUP_LABELS[d.group ?? 'no_answer'], ...who] : [d.studentLabel, d.answerText ?? 'No answer', ...who]));
  }
  logEvent('circular_form_downloaded', `${c.number} ${part} by ${x.person.name}`, x.person.id);
  return { fileName: `${c.kind}-${c.number.replace(/\//g, '-')}-${part}.csv`, csv: `${lines.join('\n')}\n` };
}

export function printDto(x: CirX, c: FormCircular): ConsentPrintDto {
  if (c.kind !== 'consent') throw badRequest('NOT_A_FORM', FORM_MSG.noConsentList);
  const rows = rowsOf(x.db, x.school, c);
  const order: ConsentGroup[] = ['consent', 'no_consent', 'no_answer'];
  const groups = order.map((key) => {
    const list = rows.filter((r) => r.dto.group === key);
    return {
      key,
      label: CONSENT_GROUP_LABELS[key],
      count: list.length,
      rows: list.map(({ dto: d }) => ({
        rollNo: d.rollNo,
        studentName: d.studentLabel,
        divisionLabel: d.divisionLabel ?? '',
        guardianLabel: d.by ? guardianLabel(d.by.name, d.by.relation) : '',
        at: d.at,
        office: d.source === 'office',
      })),
    };
  });
  logEvent('circular_consent_printed', `${c.number} by ${x.person.name}`, x.person.id);
  return { schoolName: x.school.name, number: c.number, title: c.title, audienceLabel: c.audienceLabel, closesOn: c.form.closesOn, closedAt: formClosedAt(c.form, x.now), printedAt: x.now, groups };
}

/* ---------- closing ---------- */

export function closeForm(x: CirX, c: FormCircular): FormCloseResultDto {
  const { db, acc, now } = x;
  if (acc.kind === 'trust') throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!canCloseForm(db, acc, c)) throw forbidden('NOT_ALLOWED', FORM_MSG.closeRole);
  if (c.status === 'withdrawn') throw new HttpError(409, 'CIRCULAR_WITHDRAWN', FORM_MSG.withdrawn);
  if (isFormClosed(c.form, now)) throw new HttpError(409, 'ALREADY_CLOSED', FORM_MSG.alreadyClosed);
  yearOpen(db, c);
  c.form.closedAt = now;
  c.form.closedBy = x.person.name;
  c.history.push({ at: now, text: `Closed by ${x.person.name}` });
  logEvent('circular_form_closed', `${c.number} closed early by ${x.person.name}`, x.person.id);
  return { message: closeMessage(c.kind), closedAt: now };
}

/* ---------- paper consent (a14b) ---------- */

function paperAllowed(x: CirX, c: FormCircular): void {
  const { acc } = x;
  if (c.kind !== 'consent') throw badRequest('NOT_A_FORM', FORM_MSG.pollNoPaper);
  if (acc.kind === 'trust') throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!canRecordPaperRole(acc, c)) throw forbidden('NOT_ALLOWED', FORM_MSG.paperRole);
}

export function paperOptionsDto(x: CirX, c: FormCircular, q: string | undefined): PaperOptionsDto {
  paperAllowed(x, c);
  const { db, school } = x;
  const text = (q ?? '').trim().toLowerCase();
  const rows = rowsOf(db, school, c).filter((r) => !text || r.hay.includes(text));
  const students = rows.slice(0, PAPER_LIST).map((r) => {
    const st = db.students.find((s) => s.id === r.dto.key) as StudentRecord;
    const last = latestOf(responseOf(db, c, r.dto.key));
    return {
      studentId: st.id,
      label: `${fullName(st)}, ${r.dto.divisionLabel ?? ''}${r.dto.rollNo ? `, roll ${r.dto.rollNo}` : ''}`,
      current: last && isConsentAnswer(last.answer) ? { answer: last.answer, source: last.source, at: last.at } : null,
      guardians: db.guardians.filter((g) => g.familyId === st.familyId).map((g) => ({ id: g.id, name: g.name, relation: g.relation })),
    };
  });
  return { students, more: rows.length > PAPER_LIST, receivedMin: dayOfMoment(c.sentAt ?? c.createdAt), receivedMax: x.today, paperUntil: paperUntil(c.form) };
}

export function recordPaper(x: CirX, c: FormCircular, input: Partial<PaperConsentInputDto>): PaperConsentResultDto {
  const { db, school, now } = x;
  paperAllowed(x, c);
  if (c.status === 'withdrawn') throw new HttpError(409, 'CIRCULAR_WITHDRAWN', FORM_MSG.withdrawn);
  if (x.today > paperUntil(c.form)) throw new HttpError(409, 'PAPER_WINDOW_OVER', FORM_MSG.windowOver);
  yearOpen(db, c);
  const fields: Record<string, string> = {};
  if (typeof input.studentId !== 'string' || !input.studentId) fields.studentId = 'Choose the child';
  if (typeof input.guardianId !== 'string' || !input.guardianId) fields.guardianId = 'Choose who signed the slip';
  if (!isConsentAnswer(input.answer)) fields.answer = FORM_MSG.chooseConsent;
  const dateError = checkReceivedOn(input.receivedOn, dayOfMoment(c.sentAt ?? c.createdAt), x.today);
  if (dateError) fields.receivedOn = dateError;
  const scan = checkScan(input.scanName);
  if (scan?.code === 'VALIDATION_ERROR') fields.scanName = scan.message;
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check the highlighted fields.', fields);
  if (scan) throw new HttpError(400, scan.code, scan.message, { fields: { scanName: scan.message } });
  const st = db.students.find((s) => s.id === input.studentId && s.schoolId === school.id);
  const g = st ? db.guardians.find((v) => v.id === input.guardianId && v.familyId === st.familyId) : undefined;
  if (!st || !g || !c.form.studentIds.includes(st.id)) throw new HttpError(404, 'NOT_IN_AUDIENCE', 'This child is not on the list of this form, or the guardian is not of this child.');
  const answer = input.answer as ConsentAnswer;
  const before = latestOf(responseOf(db, c, st.id));
  if (before && !input.replaceExisting) throw new HttpError(409, 'ANSWER_EXISTS', `An answer already stands: ${answerTextOf('consent', before.answer)}, recorded ${before.source === 'office' ? 'by the office' : 'in the app'} on ${dateTimeText(before.at)}.`);
  putAnswer(db, c, { familyId: st.familyId, studentId: st.id }, {
    answer,
    guardianId: g.id,
    guardianName: g.name,
    relation: g.relation,
    mobile: g.mobile,
    at: now,
    source: 'office',
    receivedOn: input.receivedOn as string,
    scanName: (input.scanName as string).trim(),
    recordedBy: x.person.name,
  });
  logEvent('circular_paper_consent', `${c.number} ${fullName(st)}: ${answer}${before ? ' (replaced an answer)' : ''} by ${x.person.name}`, x.person.id);
  const row = rowOf(db, school, c, st.id) as Row;
  return { message: paperMessage(fullName(st), answer), replaced: !!before, row: row.dto };
}

/* ---------- the parent (a13) ---------- */

export interface ParentFormX {
  db: MockDb;
  school: SchoolRecord;
  children: StudentRecord[];
  mobile: string;
  now: number;
}

export function parentFormDto(p: ParentFormX, c: FormCircular): ParentFormDto {
  const { db, now } = p;
  const closedAt = formClosedAt(c.form, now);
  const withdrawn = c.status === 'withdrawn';
  const state = withdrawn ? 'withdrawn' : closedAt !== null ? 'closed' : 'open';
  const consent = c.kind === 'consent';
  const mine = formChildren(c, p.children).sort((a, b) => placeOf(db, a, c.yearId).order.localeCompare(placeOf(db, b, c.yearId).order));
  const answers: ParentAnswerItemDto[] = mine.map((st) => {
    const last = latestOf(responseOf(db, c, consent ? st.id : st.familyId));
    return {
      studentId: consent ? st.id : null,
      childLabel: consent ? `${st.firstName}, ${placeOf(db, st, c.yearId).label}` : null,
      answer: last?.answer ?? null,
      answerText: last ? answerTextOf(c.kind, last.answer) : null,
      by: last ? guardianLabel(last.guardianName, last.relation) : null,
      byMe: !!last && last.source === 'app' && last.mobile === p.mobile,
      at: last?.at ?? null,
      source: last?.source ?? null,
    };
  });
  return {
    circularId: c.id,
    kind: c.kind,
    title: c.title,
    state,
    closesOn: c.form.closesOn,
    closedAt,
    options: consent ? CONSENT_OPTIONS.map((o) => ({ value: o.value, label: o.label })) : c.form.options.map((o) => ({ value: o, label: o })),
    answers,
    canAnswer: state === 'open',
    stateText: withdrawn ? FORM_MSG.withdrawn : closedAt !== null ? closedTextOf(c.kind) : null,
    changeNote: state === 'open' ? changeNote(c.form.closesOn) : null,
  };
}

/** Answers or changes the answer of the family (poll) or of each child (consent form). Nothing is saved when one check fails. */
export function answerForm(p: ParentFormX, c: FormCircular, input: Partial<ParentAnswerInputDto>): ParentAnswerResultDto {
  const { db, now } = p;
  if (c.status === 'withdrawn') throw new HttpError(409, 'CIRCULAR_WITHDRAWN', FORM_MSG.withdrawn);
  if (isFormClosed(c.form, now)) throw new HttpError(409, 'FORM_CLOSED', closedTextOf(c.kind));
  yearOpen(db, c);
  const given = Array.isArray(input.answers) ? input.answers : [];
  const mine = formChildren(c, p.children);
  const fields: Record<string, string> = {};
  const plan: { familyId: string; studentId?: string; answer: string }[] = [];
  if (c.kind === 'poll') {
    const first = mine[0];
    const pick = given.length === 1 ? pickOption(c.form.options, given[0]?.answer) : null;
    if (given.length === 0) fields.answers = FORM_MSG.noAnswers;
    else if (given.length > 1) fields.answers = FORM_MSG.oneAnswer;
    else if (!pick) fields.answers = FORM_MSG.chooseOption;
    else if (first) plan.push({ familyId: first.familyId, answer: pick });
  } else {
    if (given.length === 0) fields.answers = FORM_MSG.noAnswers;
    const seen = new Set<string>();
    for (const a of given) {
      const sid = typeof a?.studentId === 'string' ? a.studentId : '';
      const child = p.children.find((s) => s.id === sid);
      if (!child) throw forbidden('NOT_YOUR_CHILD', 'That child is not in your family.');
      if (!c.form.studentIds.includes(sid)) throw forbidden('NOT_YOUR_CHILD', 'This form is not for that child.');
      if (seen.has(sid)) fields.answers = FORM_MSG.oneAnswer;
      seen.add(sid);
      if (!isConsentAnswer(a.answer)) fields[`answer_${sid}`] = FORM_MSG.chooseConsent;
      else plan.push({ familyId: child.familyId, studentId: sid, answer: a.answer });
    }
  }
  if (Object.keys(fields).length > 0) throw badRequest('VALIDATION_ERROR', Object.values(fields)[0] ?? 'Check your answer.', fields);
  for (const item of plan) {
    const g = db.guardians.find((v) => v.familyId === item.familyId && v.mobile === p.mobile);
    if (!g) throw forbidden('NOT_ALLOWED', 'Only a guardian of the family can answer.');
    const before = latestOf(responseOf(db, c, item.studentId ?? item.familyId));
    const added = putAnswer(db, c, { familyId: item.familyId, ...(item.studentId ? { studentId: item.studentId } : {}) }, { answer: item.answer, guardianId: g.id, guardianName: g.name, relation: g.relation, mobile: g.mobile, at: now, source: 'app' });
    if (added) logEvent(before ? 'circular_answer_changed' : 'circular_answered', `${c.number} ${item.studentId ?? item.familyId} by ${g.name}`);
    if (c.status === 'sent') recordRead(db, c, { familyId: item.familyId, guardianId: g.id, channel: 'app', at: now });
  }
  return { message: FORM_MSG.saved, form: parentFormDto(p, c) };
}
