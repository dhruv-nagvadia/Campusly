import type { AudienceType, CircularInputDto, CircularKind, FormBriefDto, ParentAnswerState } from '@/api/dto/communication';
import { checkCloseOn, checkOptions, closeMoment, isForm } from '@/domain/communicationForms';
import type { AcademicYearRecord, CircularFormRecord, CircularRecord, CircularResponseEntry, CircularResponseRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { logEvent } from './services';

/**
 * Flow 14a-2 low level: the form part of a circular and its answers. Nothing here imports the circular service, so the service, the views and
 * the delivery can use it without a cycle. The rules of answering, results and paper slips are in `formService.ts`.
 */

/* ---------- the form part of a circular ---------- */

export interface FormFields {
  fields: Record<string, string>;
  options: string[];
  closesOn: string;
}

/** Field messages of the poll options and the closing date (R3); empty `fields` when valid. A circular has no form part. */
export function checkFormFields(kind: CircularKind, input: Pick<CircularInputDto, 'options' | 'closeOn'>, today: string, year: AcademicYearRecord): FormFields {
  const fields: Record<string, string> = {};
  if (!isForm(kind)) return { fields, options: [], closesOn: '' };
  let options: string[] = [];
  if (kind === 'poll') {
    const r = checkOptions(input.options);
    options = r.options;
    if (r.error) fields.options = r.error;
  }
  const bad = checkCloseOn(input.closeOn, today, year.start, year.end);
  if (bad) fields.closeOn = bad;
  return { fields, options, closesOn: bad ? '' : (input.closeOn as string) };
}

/** The children of an audience on the day it goes out: an Active or Detained enrolment in the audience (the same rule as the families). */
export function audienceStudents(db: MockDb, school: SchoolRecord, yearId: string, a: { type: AudienceType; ids: readonly string[] }): string[] {
  if (a.type !== 'school' && a.type !== 'class' && a.type !== 'division') return [];
  const ids = new Set(a.ids);
  const out: string[] = [];
  for (const e of db.enrolments) {
    if (e.schoolId !== school.id || e.yearId !== yearId || (e.status !== 'active' && e.status !== 'detained')) continue;
    if (a.type === 'class' && !ids.has(e.classId)) continue;
    if (a.type === 'division' && !(e.divisionId && ids.has(e.divisionId))) continue;
    out.push(e.studentId);
  }
  return [...new Set(out)].sort();
}

/** Called when a circular goes out: a consent form freezes its children next to the families (D3). */
export function startForm(db: MockDb, school: SchoolRecord, c: CircularRecord): void {
  if (!c.form) return;
  c.form.studentIds = c.kind === 'consent' ? audienceStudents(db, school, c.yearId, c.audience) : [];
}

/** The form closes by itself at 23:59:59 of its date: released by the first read after that time (R30). */
export function closeDueForm(c: CircularRecord, now: number): void {
  const f = c.form;
  if (!f || f.closedAt !== null || now < closeMoment(f.closesOn)) return;
  f.closedAt = closeMoment(f.closesOn);
  c.history.push({ at: f.closedAt, text: 'Closed on its closing date' });
  logEvent('circular_form_closed', `${c.number} closed on its date`);
}

export const newForm = (kind: CircularKind, f: FormFields): CircularFormRecord | undefined =>
  isForm(kind) ? { options: kind === 'poll' ? f.options : [], closesOn: f.closesOn, closedAt: null, closedBy: null, studentIds: [] } : undefined;

/* ---------- answers ---------- */

export const responsesOf = (db: MockDb, circularId: string): CircularResponseRecord[] => db.circularResponses.filter((r) => r.circularId === circularId);

/** The row key: the family (poll) or the child (consent form). */
export const keyOf = (r: CircularResponseRecord): string => r.studentId ?? r.familyId;

export const responseOf = (db: MockDb, c: CircularRecord, key: string): CircularResponseRecord | undefined =>
  db.circularResponses.find((r) => r.circularId === c.id && (c.kind === 'consent' ? r.studentId === key : !r.studentId && r.familyId === key));

export const latestOf = (r: CircularResponseRecord | undefined): CircularResponseEntry | undefined => r?.history[r.history.length - 1];

/**
 * Adds one answer. Poll: key is the family; consent form: key is the child. The same answer from the app again changes nothing.
 * Returns whether a history row was added.
 */
export function putAnswer(db: MockDb, c: CircularRecord, target: { familyId: string; studentId?: string }, entry: CircularResponseEntry): boolean {
  const key = target.studentId ?? target.familyId;
  let rec = responseOf(db, c, key);
  if (rec && entry.source === 'app' && latestOf(rec)?.answer === entry.answer) return false;
  if (!rec) {
    rec = { circularId: c.id, familyId: target.familyId, ...(target.studentId ? { studentId: target.studentId } : {}), history: [] };
    db.circularResponses.push(rec);
  }
  rec.history.push(entry);
  return true;
}

/** Families that answered (poll) or children with an answer (consent form). */
export const respondedOf = (db: MockDb, c: CircularRecord): number => responsesOf(db, c.id).filter((r) => r.history.length > 0).length;

export const totalOf = (c: CircularRecord): number => (c.kind === 'consent' ? (c.form?.studentIds.length ?? 0) : c.familyIds.length);

/** The state of a poll or consent form on a list row and the detail header. */
export function formBrief(db: MockDb, c: CircularRecord): FormBriefDto | undefined {
  if (!c.form) return undefined;
  return { closesOn: c.form.closesOn, closed: c.form.closedAt !== null, responded: respondedOf(db, c), total: totalOf(c) };
}

/* ---------- the parent's side ---------- */

/** The children of the parent this form asks about: a consent form one answer per child of the frozen list, a poll one per family. */
export function formChildren(c: CircularRecord, children: StudentRecord[]): StudentRecord[] {
  const f = c.form;
  if (!f) return [];
  if (c.kind === 'consent') return children.filter((s) => f.studentIds.includes(s.id));
  const first = children.find((s) => c.familyIds.includes(s.familyId));
  return first ? [first] : [];
}

/** What the family still has to do (list row). A withdrawn or closed form is `closed`. */
export function answerStateOf(db: MockDb, c: CircularRecord, children: StudentRecord[]): ParentAnswerState | undefined {
  if (!c.form) return undefined;
  if (c.status === 'withdrawn' || c.form.closedAt !== null) return 'closed';
  const mine = formChildren(c, children);
  if (mine.length === 0) return 'needed';
  const answered = mine.filter((s) => !!latestOf(responseOf(db, c, c.kind === 'consent' ? s.id : s.familyId))).length;
  return answered === 0 ? 'needed' : answered < mine.length ? 'partly' : 'answered';
}
