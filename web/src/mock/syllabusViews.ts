import type {
  BoardTemplateDetailDto,
  BoardTemplateRowDto,
  BoardTemplatesDto,
  ChapterDto,
  CopySourcesDto,
  ImportTemplateDto,
  PlannerClassDto,
  PlannerDto,
  PlannerSubjectDto,
  SyllabusCountsDto,
  SyllabusDetailDto,
  SyllabusSettingsResultDto,
  SyllabusSlotDto,
  UnitDto,
} from '@/api/dto/syllabus';
import { BOARD_TEMPLATES, templateOf, type BoardTemplateDef } from '@/domain/boardSyllabus';
import { classIndex } from '@/domain/school';
import {
  importTemplateCsv,
  OUTSIDE_SCOPE,
  publishProblems,
  SECTION_LABELS,
  sectionOf,
  settingsPreview,
  STARTER_NOTE,
  SYLLABUS_LIMITS,
  totalsOf,
  TRUSTEE_READ,
} from '@/domain/syllabus';
import type { ClassRecord, SyllabusRecord } from './db';
import { forbidden, notFound } from './http';
import { canBuildClass, canOpenPlanner, isBuilderRole, isPrincipal, isTrustee, NOT_A_BUILDER, ONLY_THE_PRINCIPAL, scopeLineOf, type SylX } from './syllabusAccess';
import {
  chapterNumbers,
  classLabelOf,
  classOfId,
  classSlots,
  divisionLabelOfRec,
  divisionsOfSlot,
  locksOfSlot,
  personAllotted,
  streamLabelOf,
  syllabusById,
  syllabusOfSlot,
  teacherOf,
  workYear,
  yearEditable,
  yearOfId,
  YEAR_CLOSED_LINE,
} from './syllabusCore';
import { divisionPlanState, pendingFor, plannedFinishDefault, settingsOf } from './syllabusPlanService';
import { progressOfSlot } from './syllabusProgressCore';
import { copySourcesOf, countsOf, divisionsWithoutTeacher, divisionsWithProgress, requireBuilder, statusError, subjectNameOf } from './syllabusService';

/**
 * Flow 14c-1 reads (R1 to R4): settings, the planner, the slot of a class subject, the syllabus tree with its checklist and change log, the
 * copy sources, the board templates and the import template. Every answer carries `can` flags and a `readOnlyReason`.
 */

const NO_YEAR = 'There is no academic year yet. Set one up first.';
const OFFICE_ONLY = 'Only the office changes the syllabus.';

function yearOrFail(x: SylX) {
  const year = workYear(x.db, x.school.id);
  if (!year) throw statusError(404, 'NO_YEAR', NO_YEAR);
  return year;
}

/** Why the caller cannot change anything in this year, or null (Trustee, closed year, school lock). */
function generalReason(x: SylX, yearOpen: boolean): string | null {
  if (isTrustee(x.acc)) return TRUSTEE_READ;
  if (!yearOpen) return YEAR_CLOSED_LINE;
  return x.lock ?? null;
}

/* ---------- settings ---------- */

export function settingsView(x: SylX): SyllabusSettingsResultDto {
  if (!canOpenPlanner(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  const year = yearOrFail(x);
  const s = settingsOf(x.db, x.school.id, year);
  const open = yearEditable(year);
  const can = isPrincipal(x.acc) && open && !x.lock;
  let reason: string | null = null;
  if (!can) reason = isTrustee(x.acc) ? TRUSTEE_READ : !isPrincipal(x.acc) ? ONLY_THE_PRINCIPAL : generalReason(x, open);
  return {
    settings: s.settings,
    saved: s.saved,
    updatedBy: s.updatedBy,
    updatedAt: s.updatedAt,
    plannedFinishDefault: plannedFinishDefault(x.db, year),
    yearStart: year.start,
    yearEnd: year.end,
    can: { edit: can },
    readOnlyReason: reason,
    preview: settingsPreview(s.settings),
  };
}

/* ---------- planner ---------- */

const ZERO: SyllabusCountsDto = { units: 0, chapters: 0, topics: 0, outcomes: 0 };

function startReason(x: SylX, cls: ClassRecord, open: boolean): string | null {
  if (isTrustee(x.acc)) return TRUSTEE_READ;
  if (!canBuildClass(x.acc, cls.key)) return OUTSIDE_SCOPE;
  return generalReason(x, open);
}

export function plannerView(x: SylX, q: { classId?: string | undefined; groupId?: string | undefined }): PlannerDto {
  if (!canOpenPlanner(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  const year = yearOrFail(x);
  const open = yearEditable(year);
  const all = x.db.classes.filter((c) => c.schoolId === x.school.id && c.yearId === year.id).sort((a, b) => classIndex(a.key) - classIndex(b.key));
  const present = [...new Set(all.map((c) => sectionOf(c.key)))];
  const groups = (Object.keys(SECTION_LABELS) as (keyof typeof SECTION_LABELS)[]).filter((k) => present.includes(k)).map((k) => ({ id: k, label: SECTION_LABELS[k] }));
  const shown = all.filter((c) => (!q.classId || c.id === q.classId) && (!q.groupId || sectionOf(c.key) === q.groupId));
  const tiles = { noSyllabus: 0, draft: 0, published: 0 };
  const classes: PlannerClassDto[] = shown.map((cls) => {
    const subjects: PlannerSubjectDto[] = classSlots(x.db, cls)
      .map((slot) => ({ slot, name: subjectNameOf(x.db, slot.subjectId) }))
      .sort((a, b) => a.slot.stream.localeCompare(b.slot.stream) || a.name.localeCompare(b.name))
      .map(({ slot, name }) => {
        const syl = syllabusOfSlot(x.db, year.id, cls.id, slot.stream, slot.subjectId);
        if (!syl) tiles.noSyllabus += 1;
        else if (syl.status === 'draft') tiles.draft += 1;
        else tiles.published += 1;
        const canStart = !syl && !startReason(x, cls, open);
        return {
          subjectId: slot.subjectId,
          subjectName: name,
          stream: slot.stream,
          streamLabel: streamLabelOf(cls, slot.stream),
          syllabusId: syl?.id ?? null,
          status: syl ? syl.status : 'none',
          counts: syl ? countsOf(syl.units) : ZERO,
          source: syl?.source ?? null,
          sourceName: syl?.sourceName ?? null,
          divisions: divisionsOfSlot(x.db, cls, slot.stream).map((d) => ({
            divisionId: d.id,
            label: divisionLabelOfRec(x.db, d),
            teacherName: teacherOf(x.db, d.id, slot.subjectId, x.today)?.name ?? null,
            planState: divisionPlanState(x.db, syl, d, slot.subjectId),
            locked: locksOfSlot(x.db, year.id, cls.id, slot.stream, slot.subjectId).length > 0,
          })),
          progress: syl?.status === 'published' ? progressOfSlot(x.db, syl, cls, x.today) : null,
          can: { open: !!syl, start: canStart },
          readOnlyReason: syl || canStart ? null : startReason(x, cls, open),
        };
      });
    return { classId: cls.id, classLabel: classLabelOf(cls), board: cls.board, groupId: sectionOf(cls.key), subjects };
  });
  const build = isBuilderRole(x.acc) && open && !x.lock;
  return {
    yearId: year.id,
    yearLabel: year.name,
    yearStatus: year.status,
    groups,
    classes,
    tiles,
    pendingRequests: pendingFor(x),
    scopeLine: scopeLineOf(x.acc),
    can: { build },
    readOnlyReason: build ? null : generalReason(x, open),
  };
}

/* ---------- slot ---------- */

export function slotView(x: SylX, q: { classId?: string | undefined; subjectId?: string | undefined; stream?: string | undefined }): SyllabusSlotDto {
  if (!canOpenPlanner(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  const cls = classOfId(x.db, x.school.id, q.classId);
  if (!cls) throw notFound('This class was not found.');
  const stream = q.stream ?? '';
  if (!q.subjectId || !classSlots(x.db, cls).some((s) => s.subjectId === q.subjectId && s.stream === stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this class.');
  const year = yearOfId(x.db, cls.yearId);
  if (!year) throw notFound('This class was not found.');
  const syl = syllabusOfSlot(x.db, year.id, cls.id, stream, q.subjectId);
  const reason = startReason(x, cls, yearEditable(year));
  return {
    classId: cls.id,
    classLabel: classLabelOf(cls),
    board: cls.board,
    stream,
    streamLabel: streamLabelOf(cls, stream),
    subjectId: q.subjectId,
    subjectName: subjectNameOf(x.db, q.subjectId),
    yearId: year.id,
    yearLabel: year.name,
    yearStatus: year.status,
    syllabusId: syl?.id ?? null,
    status: syl ? syl.status : 'none',
    can: { start: !syl && !reason },
    readOnlyReason: syl ? null : reason,
  };
}

/* ---------- the syllabus ---------- */

/** A teacher reads a Published syllabus of a subject they are allotted to; the office and Trustees read every syllabus. */
function mayRead(x: SylX, syl: SyllabusRecord, cls: ClassRecord): boolean {
  if (isTrustee(x.acc) || isBuilderRole(x.acc)) return true;
  if (syl.status !== 'published') return false;
  return divisionsOfSlot(x.db, cls, syl.stream).some((d) => personAllotted(x.db, x.school.id, x.person.id, d.id, syl.subjectId, x.today));
}

export function detailView(x: SylX, sid: string | undefined): SyllabusDetailDto {
  const syl = syllabusById(x.db, x.school.id, sid);
  const cls = syl ? classOfId(x.db, x.school.id, syl.classId) : undefined;
  const year = syl ? yearOfId(x.db, syl.yearId) : undefined;
  if (!syl || !cls || !year) throw notFound('This syllabus was not found.');
  if (!isTrustee(x.acc) && !isBuilderRole(x.acc) && x.acc.role !== 'teacher') throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  if (!mayRead(x, syl, cls)) throw notFound('This syllabus was not found.');
  const numbers = chapterNumbers(syl);
  const units: UnitDto[] = syl.units.map((u, i) => ({
    id: u.id,
    number: i + 1,
    name: u.name,
    termId: u.termId,
    chapters: u.chapters.map(
      (c): ChapterDto => ({
        id: c.id,
        number: numbers.get(c.id) ?? 0,
        name: c.name,
        periods: c.periods,
        status: c.status,
        dropReason: c.dropReason,
        droppedBy: c.droppedBy,
        droppedAt: c.droppedAt,
        topics: c.topics.map((t) => ({ id: t.id, name: t.name, status: t.status })),
        outcomes: c.outcomes.map((o) => ({ id: o.id, code: o.code, text: o.text, topicIds: [...o.topicIds] })),
        divisionsWithProgress: divisionsWithProgress(x.db, c.id),
      }),
    ),
  }));
  const problems = syl.status === 'draft' ? publishProblems(syl.units) : [];
  const open = yearEditable(year);
  const builder = canBuildClass(x.acc, cls.key);
  const ok = builder && open && !x.lock;
  let reason: string | null = null;
  if (!ok) reason = isTrustee(x.acc) ? TRUSTEE_READ : !isBuilderRole(x.acc) ? OFFICE_ONLY : !builder ? OUTSIDE_SCOPE : generalReason(x, open);
  const changes = x.db.syllabusChanges
    .filter((c) => c.syllabusId === syl.id)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => b.c.at - a.c.at || b.i - a.i)
    .map(({ c }) => ({ id: c.id, version: c.version, kind: c.kind, detail: c.detail, reason: c.reason, by: c.by, at: c.at, divisionsWithProgress: c.divisionsWithProgress }));
  return {
    id: syl.id,
    classId: cls.id,
    classLabel: classLabelOf(cls),
    board: cls.board,
    stream: syl.stream,
    streamLabel: streamLabelOf(cls, syl.stream),
    subjectId: syl.subjectId,
    subjectName: subjectNameOf(x.db, syl.subjectId),
    yearId: year.id,
    yearLabel: year.name,
    yearStatus: year.status,
    status: syl.status,
    source: syl.source,
    sourceName: syl.sourceName,
    version: syl.version,
    createdBy: syl.createdBy,
    createdAt: syl.createdAt,
    publishedBy: syl.publishedBy,
    publishedAt: syl.publishedAt,
    units,
    totals: totalsOf(syl.units),
    terms: year.terms.map((t) => ({ id: t.id, name: t.name })),
    limits: SYLLABUS_LIMITS,
    divisionsNoTeacher: divisionsWithoutTeacher(x.db, cls, syl, x.today),
    publishProblems: problems,
    changes,
    can: {
      editDraft: ok && syl.status === 'draft',
      change: ok && syl.status === 'published',
      publish: ok && syl.status === 'draft' && problems.length === 0,
      delete: ok && syl.status === 'draft',
    },
    readOnlyReason: reason,
  };
}

/* ---------- copy sources, templates, import template ---------- */

export function copySourcesView(x: SylX, q: { classId?: string | undefined; subjectId?: string | undefined; stream?: string | undefined }): CopySourcesDto {
  const cls = classOfId(x.db, x.school.id, q.classId);
  if (!cls) throw notFound('This class was not found.');
  requireBuilder(x, cls);
  const stream = q.stream ?? '';
  if (!q.subjectId || !classSlots(x.db, cls).some((s) => s.subjectId === q.subjectId && s.stream === stream)) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this class.');
  const items = copySourcesOf(x, cls, q.subjectId, stream).map((r) => ({
    syllabusId: r.syl.id,
    yearLabel: r.yearName,
    classLabel: classLabelOf(r.cls),
    streamLabel: streamLabelOf(r.cls, r.syl.stream),
    subjectName: subjectNameOf(x.db, r.syl.subjectId),
    status: r.syl.status,
    counts: r.counts,
    droppedLeftOut: r.droppedLeftOut,
    sameSlot: r.sameSlot,
  }));
  return { items, reason: items.length === 0 ? 'There is no earlier syllabus to copy.' : null };
}

function templateRow(x: SylX, t: BoardTemplateDef): BoardTemplateRowDto {
  const cls = x.db.classes.find((c) => c.schoolId === x.school.id && c.board === t.board && c.key === t.classKey);
  const subject = x.db.subjects.find((s) => s.schoolId === x.school.id && s.code === t.subjectCode);
  const chapters = t.units.reduce((n, u) => n + u.chapters.length, 0);
  return {
    id: t.id,
    title: t.title,
    edition: t.edition,
    board: t.board,
    classLabel: cls ? classLabelOf(cls) : `Class ${t.classKey}`,
    subjectName: subject?.name ?? t.subjectCode,
    streamLabel: t.stream ? (cls ? streamLabelOf(cls, t.stream) : t.stream) : null,
    counts: {
      units: t.units.length,
      chapters,
      topics: t.units.reduce((n, u) => n + u.chapters.reduce((m, c) => m + c.topics.length, 0), 0),
      outcomes: t.units.reduce((n, u) => n + u.chapters.reduce((m, c) => m + c.outcomes.length, 0), 0),
    },
    sourceNote: STARTER_NOTE,
  };
}

export function templatesView(x: SylX, q: { classId?: string | undefined; subjectId?: string | undefined }): BoardTemplatesDto {
  const cls = classOfId(x.db, x.school.id, q.classId);
  if (!cls) throw notFound('This class was not found.');
  requireBuilder(x, cls);
  const subject = x.db.subjects.find((s) => s.id === q.subjectId && s.schoolId === x.school.id);
  if (!subject) throw statusError(404, 'NOT_A_CLASS_SUBJECT', 'This subject is not taught in this class.');
  const items = BOARD_TEMPLATES.filter((t) => t.board === cls.board && t.classKey === cls.key && t.subjectCode === subject.code).map((t) => templateRow(x, t));
  return { items, reason: items.length === 0 ? `No board template for ${cls.board} ${classLabelOf(cls)} ${subject.name} yet.` : null };
}

export function templateView(x: SylX, templateId: string | undefined): BoardTemplateDetailDto {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  const t = templateId ? templateOf(templateId) : undefined;
  if (!t) throw statusError(404, 'TEMPLATE_NOT_FOUND', 'This board template was not found.');
  return { ...templateRow(x, t), units: structuredClone(t.units) };
}

export function importTemplateView(x: SylX): ImportTemplateDto {
  if (isTrustee(x.acc)) throw forbidden('READ_ONLY', TRUSTEE_READ);
  if (!isBuilderRole(x.acc)) throw forbidden('NOT_ALLOWED', NOT_A_BUILDER);
  return { fileName: 'syllabus-import-template.csv', csv: importTemplateCsv() };
}
