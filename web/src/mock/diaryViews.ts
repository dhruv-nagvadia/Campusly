import type {
  DiaryHomeDto,
  DiaryRulesResultDto,
  HomeworkDetailDto,
  HomeworkListDto,
  HomeworkOptionsDto,
  HomeworkOverviewDto,
  HomeworkPairDto,
  HomeworkRowDto,
  HomeworkScope,
  HomeworkSlotDto,
  HomeworkStatus,
  HomeworkType,
  OverviewDivisionRowDto,
  ParentDiaryDto,
  ParentHomeworkItemDto,
  ParentHomeworkListDto,
  SubmissionDto,
} from '@/api/dto/diary';
import { addDaysIso, eachDate } from '@/domain/academic';
import {
  CLASSWORK_DAYS_BACK,
  classNumberOf,
  diaryRulesPreview,
  dueStateOf,
  homeworkExpected,
  INSTRUCTIONS_MAX,
  meanPercent,
  onlineOffered,
  OVERVIEW_DAYS,
  PAGE_SIZE,
  PARENT_PAGE_SIZE,
  REASON_MAX,
  REASON_MIN,
  REMARK_MAX,
  seenPercent,
  SUBMIT_MB,
  SUBMIT_PDFS,
  SUBMIT_PHOTOS,
  TITLE_MAX,
} from '@/domain/diary';
import { CLASS_LABELS, scopeCovers, scopeLabel, type LeaderScope } from '@/domain/school';
import { classOf, currentYear, divisionsOfYear, holidayNames, labelOf, noSchoolReason, schoolDates, type RosterRow } from './attendanceService';
import { dayOf } from './circularService';
import type { AcademicYearRecord, DivisionRecord, HomeworkRecord, MockDb, SchoolRecord, StudentRecord } from './db';
import { canEditHomework, canExportRegister, canReview, canSaveRules, canSeeDivision, canSeeHomework, canWithdrawHomework, isLeader, isOffice, isTeacher, isTrustee, NO_PAIRS, RULES_READ_ONLY, pairsOf } from './diaryAccess';
import {
  audienceDate,
  audienceOf,
  diaryRulesRecordOf,
  divisionClassNumber,
  divisionOf,
  figuresOf,
  homeworkWarnings,
  Memo,
  missedFor,
  nameOfStudent,
  postedDayOf,
  subjectNameOf,
  submissionOf,
  taughtOnChoices,
  yearLock,
  type DiaryX,
} from './diaryHomeworkService';
import { newNotesFor } from './diaryNotesCore';
import { HttpError, notFound } from './http';
import { enrolmentOf } from './studentService';
import { publishedCells, weekMatches, weekOfDate } from './substitutionCore';
import { ttDayOf } from './timetableService';

/** Flow 14b-I DTOs of homework, classwork, the overview, the Home cards and the parent Diary. Rules are in diaryHomeworkService.ts and diaryAccess.ts. */

const hhmm = (minutes: number): string => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/* ---------- rules ---------- */

export function rulesResultDto(x: DiaryX, lock: string | null): DiaryRulesResultDto {
  const rec = diaryRulesRecordOf(x.db, x.school.id);
  const edit = canSaveRules(x.acc) && !lock;
  return {
    rules: { ...rec.rules, approvalCategories: [...rec.rules.approvalCategories], allowedTypes: [...rec.rules.allowedTypes] },
    saved: rec.saved,
    updatedBy: rec.updatedBy,
    updatedAt: rec.updatedAt,
    can: { edit },
    readOnlyReason: lock ?? (canSaveRules(x.acc) ? null : RULES_READ_ONLY),
    preview: diaryRulesPreview(rec.rules),
  };
}

/* ---------- the post form ---------- */

export function optionsDto(x: DiaryX, dateIn: string | undefined): HomeworkOptionsDto {
  const { db, school, acc } = x;
  const date = dateIn || x.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > x.today) throw new HttpError(400, 'FUTURE_DATE', 'Choose today or an earlier day.');
  const rules = diaryRulesRecordOf(db, school.id).rules;
  const year = currentYear(db, school.id);
  const pairsDefs = isTeacher(acc) ? (date === x.today ? acc.pairs : pairsOf(db, school, acc.staffId, date)) : [];
  const memo = new Memo(db);
  const pairs: HomeworkPairDto[] = [];
  for (const p of pairsDefs) {
    const d = divisionOf(db, p.divisionId);
    if (!d || !year || d.yearId !== year.id) continue;
    const only = memo.elective(d, p.subjectId);
    const classNumber = divisionClassNumber(db, d);
    pairs.push({
      divisionId: d.id,
      divisionLabel: labelOf(db, d),
      classNumber,
      subjectId: p.subjectId,
      subjectName: subjectNameOf(db, p.subjectId),
      onlineAllowed: onlineOffered(classNumber, 'homework', rules),
      studentCount: memo.roll(d, x.today).filter((r) => !only || only.has(r.student.id)).length,
      postedToday: db.homework.filter((h) => h.divisionId === d.id && h.type === 'homework' && h.status === 'posted' && postedDayOf(h) === x.today).length,
      cover: p.cover,
    });
  }
  pairs.sort((a, b) => a.classNumber - b.classNumber || a.divisionLabel.localeCompare(b.divisionLabel) || a.subjectName.localeCompare(b.subjectName));
  const slots: HomeworkSlotDto[] = [];
  const day = ttDayOf(date);
  if (year && day && pairs.length > 0) {
    const week = weekOfDate(db, school, date);
    for (const c of publishedCells(db, school, date)) {
      if (c.day !== day || !weekMatches(c.week, week) || !pairs.some((p) => p.divisionId === c.divisionId && p.subjectId === c.subjectId)) continue;
      if (slots.some((s) => s.divisionId === c.divisionId && s.slot === c.slot)) continue;
      slots.push({ divisionId: c.divisionId, subjectId: c.subjectId, slot: c.slot, start: hhmm(c.start), end: hhmm(c.end), label: `${c.slot} · ${hhmm(c.start)} to ${hhmm(c.end)}` });
    }
    slots.sort((a, b) => a.start.localeCompare(b.start));
  }
  const lock = year ? null : 'There is no current academic year.';
  const canPost = isTeacher(acc) && !lock && pairs.length > 0;
  const choices = year ? taughtOnChoices(db, year, x.today) : [x.today];
  return {
    date,
    today: x.today,
    yearName: year?.name ?? null,
    canPost,
    postReason: canPost ? null : lock ?? (isTeacher(acc) ? NO_PAIRS : acc.kind === 'trust' ? 'Trustees can read homework but not post it.' : 'Only a subject teacher can post homework.'),
    pairs,
    slots,
    taughtOnFrom: choices[choices.length - 1] ?? x.today,
    limits: { titleMax: TITLE_MAX, instructionsMax: INSTRUCTIONS_MAX, attachments: rules.maxAttachments, fileMb: rules.maxFileMb, voiceSec: rules.maxVoiceSec, allowedTypes: [...rules.allowedTypes], classworkDaysBack: CLASSWORK_DAYS_BACK, remarkMax: REMARK_MAX, reasonMin: REASON_MIN, reasonMax: REASON_MAX },
    dailyLimit: rules.dailyLimit,
  };
}

export function warningsDto(x: DiaryX, divisionIds: string[], type: HomeworkType, dueDate: string | undefined): { warnings: ReturnType<typeof homeworkWarnings> } {
  const year = currentYear(x.db, x.school.id);
  if (!year) return { warnings: [] };
  return { warnings: homeworkWarnings(x.db, x.school, year, divisionIds, type === 'classwork' ? 'classwork' : 'homework', dueDate, x.today) };
}

/* ---------- rows ---------- */

export function rowDto(x: DiaryX, m: Memo, hw: HomeworkRecord): HomeworkRowDto {
  const d = divisionOf(x.db, hw.divisionId) as DivisionRecord;
  const rows = audienceOf(m, hw, audienceDate(x.db, hw, x.today));
  const f = figuresOf(hw, rows);
  return {
    id: hw.id,
    type: hw.type,
    status: hw.status,
    divisionId: hw.divisionId,
    divisionLabel: labelOf(x.db, d),
    subjectId: hw.subjectId,
    subjectName: subjectNameOf(x.db, hw.subjectId),
    title: hw.title,
    dueDate: hw.dueDate,
    taughtOn: hw.taughtOn,
    postedAt: hw.postedAt,
    postedBy: { id: hw.postedByPersonId, name: hw.postedByName },
    mine: hw.postedByPersonId === x.person.id,
    edited: hw.editedAt !== null,
    editedAt: hw.editedAt,
    attachmentCount: hw.attachments.length,
    online: hw.online,
    students: f.students,
    seenCount: f.seen,
    seenPercent: seenPercent(f.seen, f.students),
    submitted: f.submitted,
    toReview: f.toReview,
    reviewed: f.reviewed,
    redo: f.redo,
    late: f.late,
  };
}

/** Homework of the school the caller may open, newest first. */
function scopeList(x: DiaryX, scope: HomeworkScope): HomeworkRecord[] {
  const { db, school, acc } = x;
  const all = db.homework.filter((h) => h.schoolId === school.id);
  let out: HomeworkRecord[];
  if (scope === 'mine') out = all.filter((h) => h.postedByPersonId === x.person.id);
  else if (scope === 'class') out = all.filter((h) => acc.ownDivisions.has(h.divisionId));
  else if (isTeacher(acc)) throw new HttpError(403, 'NOT_ALLOWED', 'Your list shows your own homework and your class.');
  else out = all.filter((h) => canSeeHomework(db, acc, h));
  return out.sort((a, b) => b.postedAt - a.postedAt);
}

export interface ListQuery {
  scope?: string;
  divisionId?: string;
  subjectId?: string;
  type?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: string;
}

export function listDto(x: DiaryX, q: ListQuery): HomeworkListDto {
  const { db, school, acc } = x;
  const scope: HomeworkScope = q.scope === 'mine' || q.scope === 'class' || q.scope === 'school' ? q.scope : isTeacher(acc) ? 'mine' : 'school';
  const base = scopeList(x, scope);
  const status = q.status === 'posted' || q.status === 'withdrawn' ? (q.status as HomeworkStatus) : undefined;
  const type = q.type === 'homework' || q.type === 'classwork' ? q.type : undefined;
  const filtered = base.filter(
    (h) =>
      (!q.divisionId || h.divisionId === q.divisionId) &&
      (!q.subjectId || h.subjectId === q.subjectId) &&
      (!type || h.type === type) &&
      (!status || h.status === status) &&
      (!q.from || postedDayOf(h) >= q.from) &&
      (!q.to || postedDayOf(h) <= q.to),
  );
  const page = Math.max(1, Number(q.page) || 1);
  const memo = new Memo(db);
  const items = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((h) => rowDto(x, memo, h));
  const weekAgo = addDaysIso(x.today, -6);
  const divisions = new Map<string, string>();
  const subjects = new Map<string, string>();
  for (const h of base) {
    const d = divisionOf(db, h.divisionId);
    if (d) divisions.set(d.id, labelOf(db, d));
    subjects.set(h.subjectId, subjectNameOf(db, h.subjectId));
  }
  for (const p of acc.pairs) {
    const d = divisionOf(db, p.divisionId);
    if (d) divisions.set(d.id, labelOf(db, d));
    subjects.set(p.subjectId, subjectNameOf(db, p.subjectId));
  }
  const year = currentYear(db, school.id);
  const canPost = isTeacher(acc) && !!year && acc.pairs.length > 0;
  const toReview = base.filter((h) => h.status === 'posted' && canReview(acc, h)).reduce((n, h) => n + h.submissions.filter((s) => s.status === 'submitted').length, 0);
  return {
    scope,
    tiles: { postedThisWeek: base.filter((h) => h.status === 'posted' && postedDayOf(h) >= weekAgo).length, toReview },
    items,
    total: filtered.length,
    page,
    pageSize: PAGE_SIZE,
    divisions: [...divisions].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
    subjects: [...subjects].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    hasClassTab: acc.ownDivisions.size > 0,
    can: { post: canPost },
    postReason: canPost ? null : isTeacher(acc) ? (year ? NO_PAIRS : 'There is no current academic year.') : 'Only a subject teacher can post homework.',
    readOnlyReason: year ? null : 'This year is closed.',
  };
}

/* ---------- detail ---------- */

function slotLabelOf(x: DiaryX, hw: HomeworkRecord): string | null {
  if (!hw.slot || !hw.taughtOn) return null;
  const day = ttDayOf(hw.taughtOn);
  const week = weekOfDate(x.db, x.school, hw.taughtOn);
  const c = day ? publishedCells(x.db, x.school, hw.taughtOn).find((v) => v.divisionId === hw.divisionId && v.slot === hw.slot && v.day === day && weekMatches(v.week, week)) : undefined;
  return c ? `${hw.slot} · ${hhmm(c.start)} to ${hhmm(c.end)}` : hw.slot;
}

const byRoll = (a: RosterRow, b: RosterRow): number => (a.roll ?? 1e9) - (b.roll ?? 1e9) || a.student.admissionNo.localeCompare(b.student.admissionNo);

export function detailDto(x: DiaryX, hw: HomeworkRecord): HomeworkDetailDto {
  const { db, acc } = x;
  const memo = new Memo(db);
  const base = rowDto(x, memo, hw);
  const rows = audienceOf(memo, hw, audienceDate(db, hw, x.today)).sort(byRoll);
  const lock = yearLock(db, hw.yearId);
  const open = hw.status === 'posted' && !lock;
  const toReviewAll = hw.online ? hw.submissions.filter((s) => s.status === 'submitted').length : 0;
  const review = open && hw.online && canReview(acc, hw);
  const edit = open && canEditHomework(acc, hw);
  const d = divisionOf(db, hw.divisionId) as DivisionRecord;
  return {
    ...base,
    instructions: hw.instructions,
    attachments: hw.attachments,
    slotLabel: slotLabelOf(x, hw),
    notebookNote: hw.type === 'classwork' || !hw.online ? 'Done in the notebook; no online submission.' : null,
    withdrawnReason: hw.withdrawnReason ?? null,
    withdrawnBy: hw.withdrawnBy ?? null,
    withdrawnAt: hw.withdrawnAt ?? null,
    history: hw.history.map((h) => ({ at: h.at, by: h.by, kind: h.kind, before: h.before, reason: h.reason })).sort((a, b) => b.at - a.at),
    studentRows: rows.map((r) => {
      const seen = hw.seen.find((s) => s[0] === r.student.id);
      const g = seen ? db.guardians.find((v) => v.id === seen[1]) : undefined;
      const sub = hw.online ? submissionOf(hw, r.student.id) : undefined;
      return {
        studentId: r.student.id,
        roll: r.roll,
        name: nameOfStudent(r.student),
        seen: !!seen,
        seenBy: g?.name ?? null,
        seenAt: seen?.[2] ?? null,
        submission: sub ? { status: sub.status, late: sub.late, submittedAt: sub.submittedAt, fileCount: sub.files.length, remark: sub.remark } : null,
      };
    }),
    reviewAllCount: toReviewAll,
    can: {
      edit,
      withdraw: open && canWithdrawHomework(acc, hw),
      review,
      reviewAll: review && toReviewAll > 0,
      changeOnline: edit && hw.type === 'homework' && hw.submissions.length === 0 && onlineOffered(divisionClassNumber(db, d), hw.type, diaryRulesRecordOf(db, hw.schoolId).rules),
    },
    readOnlyReason: hw.status === 'withdrawn' ? 'This homework was withdrawn.' : lock,
  };
}

export function submissionDto(x: DiaryX, hw: HomeworkRecord, studentId: string): SubmissionDto {
  const { db, acc } = x;
  const row = submissionOf(hw, studentId);
  const memo = new Memo(db);
  const roll = audienceOf(memo, hw, audienceDate(db, hw, x.today)).sort(byRoll);
  const st = db.students.find((s) => s.id === studentId);
  if (!row || !st) throw new HttpError(404, 'NO_SUBMISSION', 'This child has not submitted yet.');
  const withSub = roll.filter((r) => submissionOf(hw, r.student.id));
  const at = withSub.findIndex((r) => r.student.id === studentId);
  const lock = yearLock(db, hw.yearId);
  const may = canReview(acc, hw);
  const open = hw.status === 'posted' && !lock && row.status === 'submitted' && may;
  return {
    homeworkId: hw.id,
    homeworkTitle: hw.title,
    studentId,
    studentName: nameOfStudent(st),
    roll: roll.find((r) => r.student.id === studentId)?.roll ?? null,
    files: row.files,
    status: row.status,
    late: row.late,
    submittedAt: row.submittedAt,
    uploadedBy: row.uploadedBy,
    uploadedByName: row.uploadedByName,
    remark: row.remark,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    history: row.history.map((h) => ({ at: h.submittedAt, files: h.files, remark: h.remark, status: h.status })),
    prevStudentId: at > 0 ? (withSub[at - 1]?.student.id ?? null) : null,
    nextStudentId: at >= 0 && at < withSub.length - 1 ? (withSub[at + 1]?.student.id ?? null) : null,
    can: { review: open },
    readOnlyReason: hw.status === 'withdrawn' ? 'Withdrawn homework cannot be reviewed.' : lock ?? (!may ? 'Teachers of other subjects can only read.' : row.status === 'reviewed' ? 'Already reviewed.' : row.status === 'redo' ? 'Waiting for the child to send it again.' : null),
  };
}

/* ---------- overview, Home cards ---------- */

/** The divisions the caller's overview covers (HW15): a leader's scope, or the whole school. */
function overviewDivisions(x: DiaryX, year: AcademicYearRecord, classId?: string): DivisionRecord[] {
  const { db, school, acc } = x;
  return divisionsOfYear(db, school.id, year.id).filter((d) => {
    if (classId && d.classId !== classId) return false;
    if (isLeader(acc)) {
      const key = classOf(db, d)?.key;
      return !!key && scopeCovers(acc.scope as LeaderScope, key);
    }
    return isOffice(acc) || isTrustee(acc);
  });
}

/** The last N school days up to a date, oldest first. */
function schoolDaysBack(db: MockDb, year: AcademicYearRecord, date: string, n: number): string[] {
  const from = addDaysIso(date, -Math.max(40, n * 3));
  return schoolDates(db, year, from < year.start ? year.start : from, date).slice(-n);
}

function noHomeworkOf(db: MockDb, year: AcademicYearRecord, rules: { homeworkFromClass: number; noHomeworkDays: number }, divisions: readonly DivisionRecord[], date: string): { days: string[]; labels: string[] } {
  const days = schoolDaysBack(db, year, date, rules.noHomeworkDays);
  const labels: string[] = [];
  for (const d of divisions) {
    if (d.enrolled <= 0 || !homeworkExpected(divisionClassNumber(db, d), rules)) continue;
    const any = db.homework.some((h) => h.divisionId === d.id && h.type === 'homework' && h.status === 'posted' && days.includes(postedDayOf(h)));
    if (!any) labels.push(labelOf(db, d));
  }
  return { days, labels };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayLabel = (date: string): string => `${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]} ${Number(date.slice(8, 10))}`;

export function overviewDto(x: DiaryX, q: { date?: string; classId?: string; subjectId?: string; page?: string }): HomeworkOverviewDto {
  const { db, school, acc } = x;
  const date = q.date || x.today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose a date.', { fields: { date: 'Choose a date.' } });
  if (date > x.today) throw new HttpError(400, 'FUTURE_DATE', 'Choose today or an earlier day.');
  const year = currentYear(db, school.id);
  const rules = diaryRulesRecordOf(db, school.id).rules;
  if (!year) throw notFound('There is no current academic year.');
  const divisions = overviewDivisions(x, year, q.classId);
  const ids = new Set(divisions.map((d) => d.id));
  const days = schoolDaysBack(db, year, date, OVERVIEW_DAYS);
  const inWindow = db.homework.filter((h) => h.schoolId === school.id && h.yearId === year.id && h.status === 'posted' && ids.has(h.divisionId) && days.includes(postedDayOf(h)));
  const memo = new Memo(db);
  const rowsOf = inWindow.map((h) => ({ h, f: figuresOf(h, audienceOf(memo, h, audienceDate(db, h, x.today))) }));
  const homework = rowsOf.filter((r) => r.h.type === 'homework');
  const byDivision: OverviewDivisionRowDto[] = divisions.map((d) => {
    const counts = days.map((day) => homework.filter((r) => r.h.divisionId === d.id && postedDayOf(r.h) === day).length);
    const classNumber = divisionClassNumber(db, d);
    return { divisionId: d.id, label: labelOf(db, d), classNumber, expected: homeworkExpected(classNumber, rules), counts, total: counts.reduce((n, c) => n + c, 0) };
  });
  const none = noHomeworkOf(db, year, rules, divisions, date);
  const online = homework.filter((r) => r.h.online);
  const latestAll = inWindow
    .filter((h) => !q.subjectId || h.subjectId === q.subjectId)
    .sort((a, b) => b.postedAt - a.postedAt);
  const page = Math.max(1, Number(q.page) || 1);
  const classes = [...new Map(divisions.map((d) => [d.classId, classOf(db, d)?.key])).entries()]
    .filter((e): e is [string, NonNullable<(typeof e)[1]>] => !!e[1])
    .map(([id, key]) => ({ id, label: CLASS_LABELS[key], n: classNumberOf(key) }))
    .sort((a, b) => a.n - b.n)
    .map(({ id, label }) => ({ id, label }));
  return {
    date,
    days: days.map((d) => ({ date: d, label: dayLabel(d) })),
    tiles: {
      postedIn5Days: homework.length,
      seenAveragePercent: meanPercent(homework.map((r) => seenPercent(r.f.seen, r.f.students)).filter((v): v is number => v !== null)),
      noHomework: { count: none.labels.length, divisions: none.labels },
      online: online.length === 0 ? null : { submitted: online.reduce((n, r) => n + r.f.submitted, 0), expected: online.reduce((n, r) => n + r.f.students, 0) },
    },
    byDivision,
    latest: latestAll.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((h) => rowDto(x, memo, h)),
    total: latestAll.length,
    page,
    pageSize: PAGE_SIZE,
    classes,
    scopeLine: isLeader(acc) ? `Your scope: ${scopeLabel(acc.scope as LeaderScope)}` : null,
    can: { export: canExportRegister(acc), openRules: acc.kind === 'school' && (acc.role === 'principal' || acc.role === 'administrative_officer') },
    readOnlyReason: isTrustee(acc) ? 'Trustees can read the overview but not change anything.' : null,
  };
}

export function homeDto(x: DiaryX): DiaryHomeDto {
  const { db, school, acc } = x;
  let homeworkToReview: number | null = null;
  if (isTeacher(acc)) {
    homeworkToReview = db.homework.filter((h) => h.schoolId === school.id && h.status === 'posted' && h.online && !yearLock(db, h.yearId) && canReview(acc, h)).reduce((n, h) => n + h.submissions.filter((s) => s.status === 'submitted').length, 0);
  }
  let divisionsWithNoHomework: number | null = null;
  const year = currentYear(db, school.id);
  if (isLeader(acc) && year) {
    divisionsWithNoHomework = noHomeworkOf(db, year, diaryRulesRecordOf(db, school.id).rules, overviewDivisions(x, year), x.today).labels.length;
  }
  return { homeworkToReview, divisionsWithNoHomework };
}

/* ---------- csv (section 6): built here so the privacy rules apply on the server ---------- */

const cell = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csvOf = (header: string[], rows: (string | number | null)[][]): string => [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
const isoDay = (at: number | null): string => (at ? dayOf(at) : '');

export function submissionsCsv(x: DiaryX, hw: HomeworkRecord): { fileName: string; csv: string } {
  const memo = new Memo(x.db);
  const roll = audienceOf(memo, hw, audienceDate(x.db, hw, x.today)).sort(byRoll);
  const rows = roll.map((r) => {
    const s = submissionOf(hw, r.student.id);
    return [r.roll, nameOfStudent(r.student), s ? (s.status === 'submitted' ? 'Submitted' : s.status === 'reviewed' ? 'Reviewed' : 'Redo asked') : 'Not submitted', s ? (s.late ? 'Yes' : 'No') : '', isoDay(s?.reviewedAt ?? null), s?.remark ?? ''];
  });
  return { fileName: `submissions-${hw.id}.csv`, csv: csvOf(['Roll', 'Student', 'Status', 'Late', 'Reviewed on', 'Remark'], rows) };
}

export function registerCsv(x: DiaryX, q: { date?: string; classId?: string; subjectId?: string }): { fileName: string; csv: string } {
  const { db, school } = x;
  const year = currentYear(db, school.id);
  if (!year) throw notFound('There is no current academic year.');
  const date = q.date || x.today;
  const ids = new Set(overviewDivisions(x, year, q.classId).map((d) => d.id));
  const days = schoolDaysBack(db, year, date, OVERVIEW_DAYS);
  const memo = new Memo(db);
  const list = db.homework.filter((h) => h.schoolId === school.id && h.yearId === year.id && ids.has(h.divisionId) && days.includes(postedDayOf(h)) && (!q.subjectId || h.subjectId === q.subjectId)).sort((a, b) => a.postedAt - b.postedAt);
  const rows = list.map((h) => {
    const r = rowDto(x, memo, h);
    return [postedDayOf(h), r.divisionLabel, r.subjectName, h.type === 'homework' ? 'Homework' : 'Classwork', h.title, h.postedByName, h.dueDate ?? '', r.seenPercent === null ? '' : `${r.seenPercent}%`, h.online ? r.submitted : '', h.online ? r.reviewed : '', h.status === 'withdrawn' ? 'Withdrawn' : 'Posted'];
  });
  return { fileName: `homework-register-${date}.csv`, csv: csvOf(['Posted on', 'Class', 'Subject', 'Type', 'Title', 'Teacher', 'Due date', 'Seen', 'Submitted', 'Reviewed', 'Status'], rows) };
}

/* ---------- the parent Diary ---------- */

/** The year a parent reads: the current year, or the latest closed one when none is current (read only, HW16). */
function viewYear(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  return currentYear(db, schoolId) ?? db.academicYears.filter((y) => y.schoolId === schoolId && y.status === 'closed').sort((a, b) => (a.start < b.start ? 1 : -1))[0];
}

function childDivision(db: MockDb, year: AcademicYearRecord | undefined, st: StudentRecord): DivisionRecord | undefined {
  const en = year ? enrolmentOf(db, st.id, year.id) : undefined;
  return en?.divisionId ? divisionOf(db, en.divisionId) : undefined;
}

/** Homework of the current year the child can see, newest first. Withdrawn homework never shows (HW10). */
function childHomework(db: MockDb, school: SchoolRecord, year: AcademicYearRecord, st: StudentRecord, today: string, memo: Memo): HomeworkRecord[] {
  const d = childDivision(db, year, st);
  if (!d) return [];
  const date = today > year.end ? year.end : today;
  return db.homework.filter((h) => h.schoolId === school.id && h.yearId === year.id && h.divisionId === d.id && h.status === 'posted' && audienceOf(memo, h, date).some((r) => r.student.id === st.id));
}

const dueNow = (h: HomeworkRecord, st: StudentRecord, today: string): boolean => {
  if (h.type !== 'homework' || !h.dueDate || h.dueDate < today) return false;
  const sub = h.online ? submissionOf(h, st.id) : undefined;
  return !h.online || !sub || sub.status === 'redo';
};

/** `mobile` is the signed-in guardian: `newNotes` counts the Sent notes to this guardian that nobody in the family acknowledged (14b-II, A5). */
export function parentDiaryDto(db: MockDb, school: SchoolRecord, children: StudentRecord[], today: string, mobile?: string): ParentDiaryDto {
  const year = viewYear(db, school.id);
  const memo = new Memo(db);
  const live = children.filter((c) => c.status === 'active' || c.status === 'detained');
  return {
    children: live.map((st) => {
      const d = year ? childDivision(db, year, st) : undefined;
      return {
        studentId: st.id,
        name: nameOfStudent(st),
        divisionLabel: d ? labelOf(db, d) : '',
        homeworkDue: year ? childHomework(db, school, year, st, today, memo).filter((h) => dueNow(h, st, today)).length : 0,
        newNotes: mobile ? newNotesFor(db, school.id, st, mobile) : 0,
      };
    }),
    emptyText: live.length === 0 ? 'No child is linked to this mobile number. Ask the school office.' : null,
  };
}

export function parentHomeworkDto(db: MockDb, school: SchoolRecord, st: StudentRecord, today: string, q: { type?: string; page?: string }): ParentHomeworkListDto {
  const year = viewYear(db, school.id);
  const d = childDivision(db, year, st);
  const memo = new Memo(db);
  const type = q.type === 'homework' || q.type === 'classwork' ? q.type : undefined;
  const list = (year ? childHomework(db, school, year, st, today, memo) : [])
    .filter((h) => !type || h.type === type)
    .map((h) => ({ h, day: h.type === 'classwork' && h.taughtOn ? h.taughtOn : postedDayOf(h) }))
    .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.h.postedAt - a.h.postedAt));
  const page = Math.max(1, Number(q.page) || 1);
  const lock = year ? yearLock(db, year.id) : 'This year is closed.';
  const items: ParentHomeworkItemDto[] = list.slice((page - 1) * PARENT_PAGE_SIZE, page * PARENT_PAGE_SIZE).map(({ h, day }) => {
    const sub = h.online ? submissionOf(h, st.id) : undefined;
    const online = h.type === 'homework' && h.online;
    const reviewed = sub?.status === 'reviewed';
    return {
      id: h.id,
      type: h.type,
      day,
      subjectName: subjectNameOf(db, h.subjectId),
      teacherName: h.postedByName,
      title: h.title,
      instructions: h.instructions,
      attachments: h.attachments,
      dueDate: h.dueDate,
      dueState: dueStateOf(h.dueDate, today),
      taughtOn: h.taughtOn,
      postedAt: h.postedAt,
      edited: h.editedAt !== null,
      editedAt: h.editedAt,
      missedInClass: missedFor(db, h, st.id),
      online,
      seen: h.seen.some((s) => s[0] === st.id),
      submission: sub ? { status: sub.status, late: sub.late, submittedAt: sub.submittedAt, fileCount: sub.files.length, remark: sub.remark } : null,
      canSubmit: online && !lock && !reviewed,
      submitReason: !online ? null : lock ?? (reviewed ? 'Reviewed' : null),
    };
  });
  return {
    studentId: st.id,
    childName: nameOfStudent(st),
    divisionLabel: d ? labelOf(db, d) : '',
    yearName: year?.name ?? null,
    items,
    total: list.length,
    page,
    pageSize: PARENT_PAGE_SIZE,
    readOnlyReason: lock,
    submitLimits: { photos: SUBMIT_PHOTOS, pdfs: SUBMIT_PDFS, fileMb: SUBMIT_MB },
  };
}

export { eachDate, holidayNames, noSchoolReason, canSeeDivision };
