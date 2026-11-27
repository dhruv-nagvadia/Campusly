import type {
  ResultAcknowledgeInputDto,
  ResultAcknowledgeResultDto,
  ResultListItemDto,
  ResultRecheckInputDto,
  ResultRecheckResultDto,
  ResultViewDto,
  ResultsFamilyChildDto,
  ResultsFamilyListDto,
  ResultsFamilyState,
} from '@/api/dto/results';
import { shortDate } from '@/domain/calendar';
import { classIndex } from '@/domain/school';
import { fullName } from '@/domain/students';
import { RESULTS_TEXTS } from '@/domain/results';
import { forbidden, notFound } from './http';
import type { AcademicYearRecord, ExamRecord, GuardianRecord, MockDb, ResultPublicationRecord, StudentRecord } from './db';
import { classLabelById, dayOf, priorAnswer, rememberAnswer, requestKey, studentName, validRequestId, yearIsEditable } from './marksCore';
import { logEvent } from './services';
import {
  divisionResults,
  familyVisible,
  firstNameOf,
  guardianOfMobile,
  idxOf,
  newCache,
  pubById,
  resErr,
  resultSettingsOf,
  studentDivisionOf,
  type ResCache,
  type ResCtx,
} from './resultCore';
import { raiseRecheck } from './resultRecheck';
import { ackDto, listItemDto, resultViewDto, viewPubOf, type Viewer } from './resultView';
import { tickResultJobs } from './resultPublish';

/**
 * The family side of Flow 15c-1: the list and the one result of a parent (c9) and of a student (c10), the acknowledgement and the re-check request. A child's
 * result is only ever answered to the child's own guardians and to the student (RS21): a parent of another child gets 404 `NOT_YOUR_CHILD` and the access is
 * logged. A limited guardian sees the limit sentence and no result (RS20). The student is never limited and cannot acknowledge or ask (RS12, RS22).
 */

export interface FamilyAuth {
  c: ResCtx;
  kids: StudentRecord[];
  mode: 'parent' | 'student';
  mobile: string;
  personId: string;
  by: string;
}

const yearOf = (db: MockDb, schoolId: string): AcademicYearRecord | undefined =>
  db.academicYears.find((y) => y.schoolId === schoolId && y.status === 'current') ??
  db.academicYears.filter((y) => y.schoolId === schoolId && y.status === 'closed').sort((a, b) => b.end.localeCompare(a.end))[0];

const activeEnrolment = (db: MockDb, studentId: string, yearId: string) => db.enrolments.find((e) => e.studentId === studentId && e.yearId === yearId && (e.status === 'active' || e.status === 'detained'));

/** The student is below the class from which the school shows results to students (RSD21). */
function belowStudentClass(db: MockDb, schoolId: string, st: StudentRecord, yearId: string): boolean {
  const en = activeEnrolment(db, st.id, yearId) ?? db.enrolments.find((e) => e.studentId === st.id && e.yearId === yearId);
  const cls = en ? db.classes.find((c) => c.id === en.classId) : undefined;
  return !!cls && classIndex(cls.key) < classIndex(resultSettingsOf(db, schoolId).studentFromClass);
}

const viewerOf = (f: FamilyAuth, st: StudentRecord): Viewer | null => {
  if (f.mode === 'student') return { kind: 'student' };
  const g = guardianOfMobile(f.c.db, st, f.mobile);
  return g ? { kind: 'guardian', guardian: g } : null;
};

const limitedGuardian = (f: FamilyAuth, st: StudentRecord): boolean => f.mode === 'parent' && !!guardianOfMobile(f.c.db, st, f.mobile)?.resultsBlocked;

/** The results of one child that a family may see, newest first: Published and the withdrawn message of a result that was published once. */
function itemsOf(f: FamilyAuth, st: StudentRecord, yearId: string, viewer: Viewer, cache: ResCache): ResultListItemDto[] {
  const { db } = f.c;
  const out: { item: ResultListItemDto; at: number }[] = [];
  const idx = idxOf(db, yearId, cache);
  for (const p of db.resultPublications) {
    if (p.schoolId !== f.c.school.id || p.yearId !== yearId || !familyVisible(p)) continue;
    const e = db.exams.find((v) => v.id === p.examId);
    if (!e) continue;
    const mine = divisionResults(db, e, p.divisionId, f.c.today, cache).byId.get(st.id);
    if (!mine) continue;
    if (mine.row.kind === 'joiner' && studentDivisionOf(db, e, st.id, idx, f.c.today) !== p.divisionId) continue;
    out.push({ item: listItemDto(f.c, p, e, st, viewer, cache), at: p.publishedAt ?? 0 });
  }
  return out.sort((a, b) => b.at - a.at).map((o) => o.item);
}

function childDto(f: FamilyAuth, st: StudentRecord, year: AcademicYearRecord | undefined, newCount: number): ResultsFamilyChildDto {
  const en = year ? activeEnrolment(f.c.db, st.id, year.id) : undefined;
  return { studentId: st.id, name: st.firstName, classLabel: en ? classLabelById(f.c.db, en.classId) : '', newCount };
}

/** The family list (c9, c10). It never writes a view. The first read releases what is due (RS30). */
export function familyList(f: FamilyAuth, childId: string | undefined): ResultsFamilyListDto {
  const { db, school } = f.c;
  tickResultJobs(db, school, f.c.now, f.c.today);
  const cache = newCache();
  const year = yearOf(db, school.id);
  const empty = (state: ResultsFamilyState, text: string | null, children: ResultsFamilyChildDto[], chosen: StudentRecord | undefined): ResultsFamilyListDto => ({
    children,
    childId: chosen?.id ?? null,
    yearName: year?.name ?? null,
    state,
    emptyText: text,
    items: [],
    newCount: 0,
    self: f.mode === 'student' && chosen ? { studentId: chosen.id, name: chosen.firstName, classLabel: year ? (childDto(f, chosen, year, 0).classLabel) : '' } : null,
  });
  if (f.kids.length === 0) return empty('no_child', 'No child is linked to this mobile number. Ask the school office.', [], undefined);
  if (!year) return empty('no_year', 'There is no school year to show results for.', f.kids.map((k) => childDto(f, k, undefined, 0)), f.kids[0]);
  const counts = new Map<string, number>();
  const lists = new Map<string, ResultListItemDto[]>();
  for (const st of f.kids) {
    const viewer = viewerOf(f, st);
    const items = limitedGuardian(f, st) || !viewer || (f.mode === 'student' && belowStudentClass(db, school.id, st, year.id)) ? [] : itemsOf(f, st, year.id, viewer, cache);
    lists.set(st.id, items);
    counts.set(st.id, items.filter((i) => i.isNew).length);
  }
  const children = f.kids.map((k) => childDto(f, k, year, counts.get(k.id) ?? 0));
  const chosen = f.kids.find((k) => k.id === childId) ?? f.kids[0] as StudentRecord;
  const base = { children, childId: chosen.id, yearName: year.name, self: f.mode === 'student' ? { studentId: chosen.id, name: chosen.firstName, classLabel: childDto(f, chosen, year, 0).classLabel } : null };
  if (limitedGuardian(f, chosen)) return { ...base, state: 'limited', emptyText: RESULTS_TEXTS.limited, items: [], newCount: 0 };
  if (f.mode === 'student' && belowStudentClass(db, school.id, chosen, year.id)) return { ...base, state: 'class_not_allowed', emptyText: RESULTS_TEXTS.studentNotYet, items: [], newCount: 0 };
  const items = lists.get(chosen.id) ?? [];
  if (items.length === 0) return { ...base, state: 'empty', emptyText: RESULTS_TEXTS.noResultsChild(chosen.firstName), items: [], newCount: 0 };
  return { ...base, state: 'ok', emptyText: null, items, newCount: counts.get(chosen.id) ?? 0 };
}

/** The number of results with the "New" tag over all children of the caller (the badge of the Exams tab and the Home card). */
export function resultsNewOf(f: FamilyAuth): number {
  const { db, school } = f.c;
  const year = yearOf(db, school.id);
  if (!year) return 0;
  const cache = newCache();
  let n = 0;
  for (const st of f.kids) {
    const viewer = viewerOf(f, st);
    if (!viewer || limitedGuardian(f, st) || (f.mode === 'student' && belowStudentClass(db, school.id, st, year.id))) continue;
    n += itemsOf(f, st, year.id, viewer, cache).filter((i) => i.isNew).length;
  }
  return n;
}

/* ---------- one result ---------- */

interface Opened {
  pub: ResultPublicationRecord;
  e: ExamRecord;
  st: StudentRecord;
  viewer: Viewer;
}

function notYourChild(f: FamilyAuth, pid: string | undefined) {
  logEvent('result_not_your_child', `${f.by} tried a result they cannot see (${pid ?? ''})`);
  return notFound(RESULTS_TEXTS_NOT_FOUND);
}
const RESULTS_TEXTS_NOT_FOUND = 'We could not find that.';

function openOwn(f: FamilyAuth, pid: string | undefined, childId: string | undefined): Opened {
  const { db, school } = f.c;
  const pub = pubById(db, school.id, pid);
  const e = pub ? db.exams.find((v) => v.id === pub.examId) : undefined;
  if (!pub || !e || !familyVisible(pub)) throw resErr('NOT_FOUND');
  const st = f.mode === 'student' ? f.kids[0] : childId ? f.kids.find((k) => k.id === childId) : undefined;
  if (!st) throw notYourChild(f, pid);
  const mine = divisionResults(db, e, pub.divisionId, f.c.today).byId.get(st.id);
  if (!mine) throw notYourChild(f, pid);
  if (limitedGuardian(f, st)) throw resErr('NOT_FOUND');
  const viewer = viewerOf(f, st);
  if (!viewer) throw notYourChild(f, pid);
  if (f.mode === 'student' && belowStudentClass(db, school.id, st, pub.yearId)) throw forbidden('CLASS_NOT_ALLOWED', 'Your school shows results to students from a higher class.');
  return { pub, e, st, viewer };
}

/** Opening a result writes the view (first and last opened) of the guardian or the student for the version (RS11). */
function writeView(f: FamilyAuth, o: Opened): void {
  const { db } = f.c;
  if (o.pub.status !== 'published') return;
  const viewerId = o.viewer.kind === 'guardian' ? o.viewer.guardian.id : o.st.id;
  const kind = o.viewer.kind === 'guardian' ? 'guardian' : 'student';
  const have = db.resultViews.find((v) => v.publicationId === o.pub.id && v.version === o.pub.version && v.studentId === o.st.id && v.viewer === kind && v.viewerId === viewerId);
  if (have) have.lastAt = f.c.now;
  else db.resultViews.push({ publicationId: o.pub.id, version: o.pub.version, studentId: o.st.id, viewer: kind, viewerId, firstAt: f.c.now, lastAt: f.c.now });
}

export function familyView(f: FamilyAuth, pid: string | undefined, childId: string | undefined): ResultViewDto {
  const o = openOwn(f, pid, childId);
  const view = resultViewDto(f.c, viewPubOf(o.pub), o.e, o.st, o.viewer, newCache());
  writeView(f, o);
  return view;
}

/* ---------- acknowledge and ask for a re-check ---------- */

export function acknowledgeResult(f: FamilyAuth, pid: string | undefined, input: Partial<ResultAcknowledgeInputDto>): ResultAcknowledgeResultDto {
  const { db } = f.c;
  if (f.mode === 'student') throw forbidden('NOT_ALLOWED', RESULTS_TEXTS.studentCannotAcknowledge);
  const o = openOwn(f, pid, input.childId);
  const requestId = validRequestId(input.clientRequestId);
  const key = requestKey('rack', o.pub.id, `${o.st.id}:${requestId}`);
  const prior = priorAnswer<ResultAcknowledgeResultDto>(db, f.c.school.id, key);
  if (prior) return { ...prior, duplicate: true };
  if (!yearIsEditable(db, o.e)) throw resErr('YEAR_CLOSED');
  if (o.pub.status !== 'published') throw resErr('NOT_PUBLISHED');
  const guardian = (o.viewer as { kind: 'guardian'; guardian: GuardianRecord }).guardian;
  const have = db.resultAcks.find((a) => a.publicationId === o.pub.id && a.version === o.pub.version && a.studentId === o.st.id);
  let alreadyBy: string | null = null;
  if (have) {
    const g = db.guardians.find((v) => v.id === have.guardianId);
    alreadyBy = g && g.id !== guardian.id ? firstNameOf(g.name) : null;
  } else {
    db.resultAcks.push({ publicationId: o.pub.id, version: o.pub.version, studentId: o.st.id, guardianId: guardian.id, method: 'app', at: f.c.now });
    logEvent('result_acknowledged', `${o.e.name} ${studentName(o.st)}`, f.personId);
  }
  const acknowledgement = ackDto(db, viewPubOf(o.pub), o.st, o.viewer, true);
  const answer: ResultAcknowledgeResultDto = {
    acknowledgement,
    alreadyBy,
    duplicate: false,
    message: alreadyBy ? RESULTS_TEXTS.alreadyAcknowledged(alreadyBy, shortDate(dayOf(have?.at ?? f.c.now))) : RESULTS_TEXTS.acknowledged,
  };
  rememberAnswer(db, f.c.school.id, key, answer, f.c.now);
  return answer;
}

export function recheckRequest(f: FamilyAuth, pid: string | undefined, input: Partial<ResultRecheckInputDto>): ResultRecheckResultDto {
  if (f.mode === 'student') throw forbidden('NOT_ALLOWED', RESULTS_TEXTS.studentCannotAcknowledge);
  const o = openOwn(f, pid, input.childId);
  const guardian = (o.viewer as { kind: 'guardian'; guardian: GuardianRecord }).guardian;
  return raiseRecheck({ c: f.c, pub: o.pub, e: o.e, st: o.st, guardian }, input);
}

export { fullName };
