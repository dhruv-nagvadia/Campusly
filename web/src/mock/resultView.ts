import type {
  ResultAckDto,
  ResultColumnsDto,
  ResultListItemDto,
  ResultRecheckFamilyDto,
  ResultSubjectRecheckDto,
  ResultSubjectRowDto,
  ResultTrendDto,
  ResultViewDto,
} from '@/api/dto/results';
import { shortDate } from '@/domain/calendar';
import { markText } from '@/domain/examGrading';
import { ACK_METHOD_LABELS, headlineOf, rankOf, recheckWindow, RESULT_CODE_TEXT, RESULTS_TEXTS, trendOf, viewColumns, classFigures, type TrendInputPoint } from '@/domain/results';
import type { ExamRecord, GuardianRecord, MockDb, ResultPublicationRecord, StudentRecord } from './db';
import { fullName } from '@/domain/students';
import { classLabelById, dayOf, divisionLabel, marksSettingsOf, subjectNameOf } from './marksCore';
import {
  classResults,
  divisionResults,
  familyVisible,
  firstNameOf,
  isResultExam,
  newCache,
  resultSettingsOf,
  termNameOf,
  type ResCache,
  type ResCtx,
  type StudentResult,
} from './resultCore';

/**
 * The result a family (and the preview) sees, and a row of the family list (Flow 15c-1, RS7 to RS12). Everything is computed here from the locked marks, the
 * grace, the grading scale and the settings of the school at the moment of the call (RSD8). A value the settings switch off is `null`, never sent.
 */

export type Viewer = { kind: 'guardian'; guardian: GuardianRecord } | { kind: 'student' } | { kind: 'preview' };

/** The publication a view stands on: a stored row, or the stand-in of a preview before anything was published. */
export interface ViewPub {
  id: string;
  version: number;
  publishedAt: number;
  status: ResultPublicationRecord['status'];
  classId: string;
  divisionId: string;
}

export const viewPubOf = (p: ResultPublicationRecord): ViewPub => ({ id: p.id, version: p.version, publishedAt: p.publishedAt ?? 0, status: p.status, classId: p.classId, divisionId: p.divisionId });

const correctedOf = (db: MockDb, pubId: string, studentId: string, subjectId?: string): number | null => {
  let at: number | null = null;
  for (const c of db.resultCorrections) {
    if (c.publicationId !== pubId || c.studentId !== studentId || c.kind !== 'mark' || (subjectId && c.subjectId !== subjectId)) continue;
    if (at === null || c.at > at) at = c.at;
  }
  return at;
};

/** The acknowledgement of this version of a result by the family (RS12). */
export function ackOf(db: MockDb, pubId: string, version: number, studentId: string) {
  return db.resultAcks.find((a) => a.publicationId === pubId && a.version === version && a.studentId === studentId);
}

export function ackDto(db: MockDb, pub: ViewPub, st: StudentRecord, viewer: Viewer, settingsYearOpen: boolean): ResultAckDto {
  const ack = ackOf(db, pub.id, pub.version, st.id);
  if (ack) {
    const g = db.guardians.find((v) => v.id === ack.guardianId);
    const full = g?.name ?? '';
    const mine = viewer.kind === 'guardian' && viewer.guardian.id === ack.guardianId;
    const name = mine ? full : firstNameOf(full);
    return { acknowledged: true, byName: name, at: ack.at, method: ack.method, text: RESULTS_TEXTS.acknowledgedBy(name, shortDate(dayOf(ack.at))), canAcknowledge: false, reason: null };
  }
  const student = viewer.kind === 'student';
  return {
    acknowledged: false,
    byName: null,
    at: null,
    method: null,
    text: null,
    canAcknowledge: viewer.kind === 'guardian' && pub.status === 'published' && settingsYearOpen,
    reason: student ? RESULTS_TEXTS.studentCannotAcknowledge : null,
  };
}

const requestDto = (db: MockDb, r: ReturnType<typeof requestsOf>[number]): ResultRecheckFamilyDto => {
  const g = db.guardians.find((v) => v.id === r.guardianId);
  return {
    id: r.id,
    subjectId: r.subjectId,
    subjectName: subjectNameOf(db, r.subjectId),
    reason: r.reason,
    raisedAt: r.raisedAt,
    raisedByName: g?.name ?? '',
    status: r.status,
    reply: r.status === 'answered' ? (r.reply ?? null) : null,
    answeredByName: r.status === 'answered' ? (db.people.find((p) => p.id === r.answeredBy)?.name ?? null) : null,
    answeredAt: r.status === 'answered' ? (r.answeredAt ?? null) : null,
  };
};
const requestsOf = (db: MockDb, pubId: string, studentId: string) => db.resultRechecks.filter((r) => r.publicationId === pubId && r.studentId === studentId);

const subjectRecheck = (db: MockDb, pub: ViewPub, st: StudentRecord, subjectId: string, viewer: Viewer, window: ReturnType<typeof recheckWindow>, yearOpen: boolean): ResultSubjectRecheckDto => {
  if (viewer.kind === 'preview') return { canAsk: false, reason: null, requests: [] };
  const mine = requestsOf(db, pub.id, st.id).filter((r) => r.subjectId === subjectId);
  const requests = [...mine].sort((a, b) => b.raisedAt - a.raisedAt).map((r) => requestDto(db, r));
  if (viewer.kind === 'student') return { canAsk: false, reason: window.state === 'off' ? null : 'Your parents can ask for a re-check.', requests };
  const open = mine.some((r) => r.status === 'open');
  const canAsk = pub.status === 'published' && window.state === 'open' && !open && yearOpen;
  let reason: string | null = null;
  if (!canAsk) {
    if (open) reason = RESULTS_TEXTS.recheckOpenLine;
    else if (window.state === 'closed' && window.lastDay) reason = RESULTS_TEXTS.recheckClosed(shortDate(window.lastDay));
    else if (window.state === 'off') reason = RESULTS_TEXTS.recheckOff;
  }
  return { canAsk, reason, requests };
};

/** The progress lines: the child's own figures of every published result-type exam of the year. */
export function trendDto(c: ResCtx, e: ExamRecord, st: StudentRecord, cache: ResCache): ResultTrendDto {
  const { db } = c;
  const settings = resultSettingsOf(db, c.school.id);
  const points: TrendInputPoint[] = [];
  const grades = new Map<string, { overall: string | null; subjects: Map<string, string | null> }>();
  for (const p of db.resultPublications) {
    if (p.schoolId !== c.school.id || p.yearId !== e.yearId || p.status !== 'published' || p.publishedAt === undefined) continue;
    const e2 = db.exams.find((v) => v.id === p.examId);
    if (!e2 || !isResultExam(e2)) continue;
    const mine = divisionResults(db, e2, p.divisionId, c.today, cache).byId.get(st.id);
    if (!mine) continue;
    const subjects: Record<string, number | null> = {};
    const g = new Map<string, string | null>();
    for (const f of mine.figures.subjects) {
      subjects[f.subjectId] = f.leftOut ? null : f.percent;
      g.set(f.subjectId, f.grade);
    }
    points.push({ examId: e2.id, name: e2.name, publishedAt: p.publishedAt, subjects, overall: mine.figures.overallPercent });
    grades.set(e2.id, { overall: mine.figures.overallGrade, subjects: g });
  }
  const t = trendOf(points);
  const text = (percent: number | null, grade: string | null): string => (settings.show === 'grades_only' ? (grade ?? '-') : percent === null ? '-' : `${markText(percent)}%`);
  const point = (examId: string, percent: number | null, grade: string | null) => ({
    examId,
    shortName: t.exams.find((x) => x.examId === examId)?.shortName ?? '',
    percent: settings.show === 'grades_only' ? null : percent,
    grade: settings.show === 'marks_only' ? null : grade,
    text: text(percent, grade),
  });
  return {
    exams: t.exams,
    subjects: t.subjects.map((s) => ({
      subjectId: s.subjectId,
      subjectName: subjectNameOf(db, s.subjectId),
      points: s.values.map((v, i) => point(t.exams[i]?.examId ?? '', v, grades.get(t.exams[i]?.examId ?? '')?.subjects.get(s.subjectId) ?? null)),
      arrow: s.arrow,
    })),
    overall: t.overall.map((v, i) => point(t.exams[i]?.examId ?? '', v, grades.get(t.exams[i]?.examId ?? '')?.overall ?? null)),
  };
}

const NO_COLUMNS: ResultColumnsDto = { marks: false, percent: false, grade: false, remark: false, classAverage: false, highest: false, rank: false };

/** One result as a family or the preview sees it; the caller has already decided that this viewer may see this child's result. */
export function resultViewDto(c: ResCtx, pub: ViewPub, e: ExamRecord, st: StudentRecord, viewer: Viewer, cache: ResCache = newCache()): ResultViewDto {
  const { db } = c;
  const settings = resultSettingsOf(db, c.school.id);
  const year = db.academicYears.find((y) => y.id === e.yearId);
  const yearOpen = !!year && (year.status === 'current' || year.status === 'upcoming');
  const div = divisionResults(db, e, pub.divisionId, c.today, cache);
  const mine = div.byId.get(st.id) as StudentResult | undefined;
  const published = pub.publishedAt > 0 ? pub.publishedAt : c.now;
  const windowInfo = recheckWindow(dayOf(published), settings.recheckWindowDays, c.today);
  const base = {
    publicationId: pub.id,
    examId: e.id,
    examName: e.name,
    termName: termNameOf(db, e),
    classLabel: classLabelById(db, pub.classId),
    divisionLabel: divisionLabel(db, pub.divisionId),
    child: { studentId: st.id, name: fullName(st), roll: mine?.roll ?? null },
    version: pub.version,
    publishedAt: published,
    show: settings.show,
  };
  const recheck = {
    state: windowInfo.state,
    lastDay: windowInfo.lastDay,
    text:
      windowInfo.state === 'off'
        ? RESULTS_TEXTS.recheckOff
        : windowInfo.state === 'open'
          ? RESULTS_TEXTS.recheckUntil(shortDate(windowInfo.lastDay as string))
          : RESULTS_TEXTS.recheckClosed(shortDate(windowInfo.lastDay as string)),
    what: RESULTS_TEXTS.recheckWhat,
  };
  const ack = ackDto(db, pub, st, viewer, yearOpen);
  if (pub.status === 'withdrawn') {
    return {
      ...base,
      state: 'withdrawn',
      message: RESULTS_TEXTS.withdrawnFamily,
      correctedText: null,
      columns: NO_COLUMNS,
      overall: { percent: null, grade: null, rank: null, rankOf: null },
      subjects: [],
      trend: { exams: [], subjects: [], overall: [] },
      acknowledgement: { ...ack, canAcknowledge: false },
      recheck,
      isNew: false,
    };
  }
  const cls = classResults(db, e, pub.classId, c.today, cache);
  const groupOk = cls.size >= settings.groupMin;
  const columns = viewColumns(settings, groupOk);
  const grace = marksSettingsOf(db, c.school.id).graceShownToParents;
  const subjects: ResultSubjectRowDto[] = (mine?.figures.subjects ?? []).map((f) => {
    const code = f.code;
    const codeOnly = code !== null;
    const figs = classFigures(cls.totals.get(f.subjectId) ?? [], settings.groupMin);
    const remark = db.resultRemarks.find((r) => r.examId === e.id && r.studentId === st.id && r.subjectId === f.subjectId);
    const fixedAt = correctedOf(db, pub.id, st.id, f.subjectId);
    const showNumbers = columns.marks && !codeOnly && f.total !== null;
    const fig = mine?.papers.get(f.subjectId);
    return {
      subjectId: f.subjectId,
      subjectName: subjectNameOf(db, f.subjectId),
      marks: showNumbers ? f.total : null,
      max: showNumbers ? f.max : null,
      percent: columns.percent && !codeOnly ? f.percent : null,
      grade: columns.grade && !codeOnly ? f.grade : null,
      code,
      codeText: code ? RESULT_CODE_TEXT[code] : null,
      remark: remark?.text ?? null,
      remarkCorrected: !!remark?.corrected,
      classAverage: columns.classAverage ? figs.average : null,
      classHighest: columns.highest ? figs.highest : null,
      graceText: grace && (fig?.grace ?? 0) > 0 ? 'grace given' : null,
      correctedText: fixedAt === null ? null : RESULTS_TEXTS.correctedOn(shortDate(dayOf(fixedAt))),
      recheck: subjectRecheck(db, pub, st, f.subjectId, viewer, windowInfo, yearOpen),
      answerSheetId: null,
    };
  });
  const ranked = settings.rank && mine ? rankOf(cls.percents, st.id) : null;
  const fixed = correctedOf(db, pub.id, st.id);
  let isNew = false;
  if (viewer.kind === 'guardian') isNew = !ack.acknowledged;
  else if (viewer.kind === 'student') isNew = !db.resultViews.some((v) => v.publicationId === pub.id && v.version === pub.version && v.studentId === st.id && v.viewer === 'student');
  return {
    ...base,
    state: 'ok',
    message: null,
    correctedText: fixed === null ? null : RESULTS_TEXTS.correctedOn(shortDate(dayOf(fixed))),
    columns,
    overall: {
      percent: columns.percent ? (mine?.figures.overallPercent ?? null) : null,
      grade: columns.grade ? (mine?.figures.overallGrade ?? null) : null,
      rank: ranked?.rank ?? null,
      rankOf: ranked?.of ?? null,
    },
    subjects,
    trend: trendDto(c, e, st, cache),
    acknowledgement: ack,
    recheck,
    isNew,
  };
}

/** One row of the family list. */
export function listItemDto(c: ResCtx, p: ResultPublicationRecord, e: ExamRecord, st: StudentRecord, viewer: Viewer, cache: ResCache): ResultListItemDto {
  const { db } = c;
  const settings = resultSettingsOf(db, c.school.id);
  const ack = ackOf(db, p.id, p.version, st.id);
  const ackDtoValue = ackDto(db, viewPubOf(p), st, viewer, true);
  const withdrawn = p.status === 'withdrawn';
  const fixed = withdrawn ? null : correctedOf(db, p.id, st.id);
  const mine = withdrawn ? undefined : divisionResults(db, e, p.divisionId, c.today, cache).byId.get(st.id);
  let isNew = false;
  if (!withdrawn) {
    if (viewer.kind === 'student') isNew = !db.resultViews.some((v) => v.publicationId === p.id && v.version === p.version && v.studentId === st.id && v.viewer === 'student');
    else isNew = !ack;
  }
  return {
    publicationId: p.id,
    examId: e.id,
    examName: e.name,
    termName: termNameOf(db, e),
    publishedAt: p.publishedAt ?? 0,
    version: p.version,
    state: withdrawn ? 'withdrawn' : 'ok',
    isNew,
    acknowledged: !!ack && !withdrawn,
    ackText: withdrawn ? null : ackDtoValue.text,
    correctedText: fixed === null ? null : RESULTS_TEXTS.correctedOn(shortDate(dayOf(fixed))),
    headline: mine ? headlineOf(settings.show === 'grades_only' ? null : mine.figures.overallPercent, settings.show === 'marks_only' ? null : mine.figures.overallGrade, settings.show) : null,
    rechecksOpen: db.resultRechecks.filter((r) => r.publicationId === p.id && r.studentId === st.id && r.status === 'open').length,
  };
}

export { ACK_METHOD_LABELS, familyVisible };
