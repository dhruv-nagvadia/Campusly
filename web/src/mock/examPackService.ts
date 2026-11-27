import type {
  ExamCopyInputDto,
  ExamCopyResultDto,
  ExamCopySourceDto,
  ExamCopySourcesDto,
  ExamPackApplyInputDto,
  ExamPackExamDto,
  ExamPackFormulaDto,
  ExamPackPreviewDto,
  ExamPackResultDto,
  ExamPackSchemeDto,
  ExamSkippedDto,
} from '@/api/dto/exams';
import { EXAM_TEXTS, GRADING_PRESETS } from '@/domain/exams';
import { packFor, packTermFormulaText, packYearFormulaText, type PackSpec } from '@/domain/examPack';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ClassRecord, ExamGroupRecord, ExamRecord, TermFormulaLineRecord, TermFormulaRecord } from './db';
import { inScope } from './examAccess';
import {
  audit,
  classLabel,
  classesOfYear,
  coSchemeOf,
  examsOf,
  fail,
  formulaOf,
  groupById,
  groupOfClass,
  invalid,
  keysText,
  marksSchemeOf,
  needGroupWrite,
  needNoLock,
  needYearOpen,
  readOnlyError,
  schemesOf,
  settingsOf,
  writeBlock,
  yearChoices,
  yearOrThrow,
  type ExamX,
} from './examCore';
import { attachPreset } from './examGradingService';
import { makePapers } from './examService';
import { yearEditable, yearsOf } from './calendarCore';

/**
 * The starter pack and "copy from last year" (Flow 15a-1, EX16 to EX20). The preview and the result come from the same plan, so the dialog and the
 * message agree. Nothing is written by a preview. The pack never changes an exam that exists; copy never brings dates, marks or a date sheet.
 */

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const lc = (s: string): string => s.toLowerCase();

/* ---------- the pack ---------- */

interface PackPlan {
  spec: PackSpec | null;
  g: ExamGroupRecord;
  y: AcademicYearRecord;
  classes: ClassRecord[];
  exams: { spec: PackSpec['exams'][number]; term: AcademicYearRecord['terms'][number] | null; action: 'create' | 'skip'; reason: string | null }[];
  marksExists: boolean;
  coExists: boolean;
  formulas: { kind: 'term' | 'year'; termNo: 1 | 2 | null; termId: string | null; label: string; action: 'create' | 'exists' }[];
}

function planPack(x: ExamX, g: ExamGroupRecord, y: AcademicYearRecord): PackPlan {
  const { db, school } = x;
  const classes = classesOfYear(db, school.id, y.id).filter((c) => groupOfClass(db, school.id, c)?.id === g.id);
  const first = g.classKeys[0];
  const spec = g.noFormalExams ? null : packFor(g.board, first);
  const plan: PackPlan = { spec, g, y, classes, exams: [], marksExists: !!marksSchemeOf(db, school.id, y.id, g.id), coExists: !!coSchemeOf(db, school.id, y.id, g.id), formulas: [] };
  if (!spec) return plan;
  const have = examsOf(db, school.id, y.id);
  for (const e of spec.exams) {
    const term = y.terms[e.termNo - 1] ?? null;
    const exists = have.some((v) => lc(v.name) === lc(e.name) && v.classIds.some((cid) => classes.some((c) => c.id === cid)));
    plan.exams.push({ spec: e, term, action: !term || exists ? 'skip' : 'create', reason: !term ? 'This year has one term.' : exists ? 'Already exists.' : null });
  }
  const termNos: (1 | 2)[] = [1, 2];
  for (const n of termNos) {
    const term = y.terms[n - 1];
    if (!term) continue;
    plan.formulas.push({ kind: 'term', termNo: n, termId: term.id, label: term.name, action: formulaOf(db, school.id, y.id, g.id, 'term', term.id) ? 'exists' : 'create' });
  }
  if (y.terms.length >= 2) plan.formulas.push({ kind: 'year', termNo: null, termId: null, label: 'Year', action: formulaOf(db, school.id, y.id, g.id, 'year', null) ? 'exists' : 'create' });
  return plan;
}

function classTextOf(classes: readonly ClassRecord[]): string {
  return keysText(classes.map((c) => c.key));
}

function previewOf(plan: PackPlan): ExamPackPreviewDto {
  const { g } = plan;
  const base = { board: g.board, groupId: g.id, groupName: g.name, note: EXAM_TEXTS.starterNote };
  if (!plan.spec) return { ...base, available: false, unavailableText: EXAM_TEXTS.noPack, exams: [], schemes: [], formulas: [], counts: { create: 0, skip: 0 } };
  const spec = plan.spec;
  const exams: ExamPackExamDto[] = plan.exams.map((e) => ({
    name: e.spec.name,
    type: e.spec.type,
    termNo: e.spec.termNo,
    termName: e.term?.name ?? null,
    classText: classTextOf(plan.classes),
    defaultMax: e.spec.max,
    componentsText: e.spec.parts.map((p) => `${p.name} ${p.max}`).join(', '),
    action: e.action,
    reason: e.reason,
  }));
  const schemes: ExamPackSchemeDto[] = [
    { presetKey: spec.marksPreset, name: GRADING_PRESETS[spec.marksPreset].name, use: 'marks', action: plan.marksExists ? 'exists' : 'create' },
    { presetKey: spec.coPreset, name: GRADING_PRESETS[spec.coPreset].name, use: 'co_scholastic', action: plan.coExists ? 'exists' : 'create' },
  ];
  const formulas: ExamPackFormulaDto[] = plan.formulas.map((f) => ({ label: f.label, text: f.kind === 'year' ? packYearFormulaText(spec) : packTermFormulaText(spec, f.termNo as 1 | 2), action: f.action }));
  return { ...base, available: true, unavailableText: null, exams, schemes, formulas, counts: { create: exams.filter((e) => e.action === 'create').length, skip: exams.filter((e) => e.action === 'skip').length } };
}

function packGate(x: ExamX, groupId: string | undefined): ExamGroupRecord {
  if (!x.acc.write) throw readOnlyError(x);
  const g = groupById(x.db, x.school.id, groupId);
  if (!g) throw fail(404, 'NOT_FOUND', 'This exam group was not found.');
  needGroupWrite(x, g.id);
  return g;
}

export function packPreview(x: ExamX, groupId: string | undefined, yearId: string | undefined): ExamPackPreviewDto {
  if (!x.acc.write) throw readOnlyError(x);
  if (!groupById(x.db, x.school.id, groupId)) throw fail(404, 'NOT_FOUND', 'This exam group was not found.');
  const g = packGate(x, groupId);
  const y = yearOrThrow(x.db, x.school.id, yearId);
  return previewOf(planPack(x, g, y));
}

const formulaLines = (spec: PackSpec, kind: 'term' | 'year', y: AcademicYearRecord): TermFormulaLineRecord[] =>
  kind === 'term'
    ? spec.termLines.map((l) => ({ id: id('frl'), source: { kind: 'type_set' as const, examType: l.type }, contributes: l.contributes, bestOf: l.bestOf }))
    : spec.yearLines.map((l) => ({ id: id('frl'), source: { kind: 'term' as const, termId: (l.term === 'last' ? y.terms[y.terms.length - 1] : y.terms[l.term - 1])?.id ?? '' }, contributes: l.contributes, bestOf: null }));

/** Creates the exams, Draft formulas and starter scales of the plan. Used by the call and by the seed (no access checks here). */
export function writePack(x: ExamX, plan: PackPlan, requestId?: string): ExamPackResultDto {
  const { db, school } = x;
  const spec = plan.spec as PackSpec;
  const skipped: ExamSkippedDto[] = [];
  const examIds: string[] = [];
  for (const p of plan.exams) {
    if (p.action === 'skip') {
      skipped.push({ name: p.spec.name, reason: p.reason ?? 'Skipped.' });
      continue;
    }
    const e: ExamRecord = {
      id: id('exm'),
      schoolId: school.id,
      yearId: plan.y.id,
      name: p.spec.name,
      type: p.spec.type,
      termId: (p.term as NonNullable<typeof p.term>).id,
      groupId: plan.g.id,
      classIds: plan.classes.map((c) => c.id),
      from: null,
      to: null,
      defaultMax: p.spec.max,
      papers: plan.classes.flatMap((c) => makePapers(db, plan.y.id, c.id, p.spec.max)),
      source: { kind: 'pack', text: spec.sourceText },
      ...(requestId ? { requestId } : {}),
      createdBy: x.person.id,
      createdAt: x.now,
      updatedBy: x.person.id,
      updatedAt: x.now,
    };
    if (p.spec.parts.length > 0) {
      for (const paper of e.papers) paper.components = p.spec.parts.map((part, i) => ({ id: id('exc'), name: part.name, max: part.max, order: i + 1, enteredBy: 'whole' as const }));
    }
    db.exams.push(e);
    examIds.push(e.id);
  }
  let formulas = 0;
  const roundTo = settingsOf(db, school.id).roundTo;
  for (const f of plan.formulas) {
    if (f.action === 'exists') continue;
    const rec: TermFormulaRecord = {
      id: id('frm'),
      schoolId: school.id,
      yearId: plan.y.id,
      groupId: plan.g.id,
      kind: f.kind,
      termId: f.termId,
      termTotal: 100,
      roundTo,
      lines: formulaLines(spec, f.kind, plan.y),
      status: 'draft',
      version: 1,
      updatedBy: x.person.id,
      updatedAt: x.now,
    };
    db.termFormulas.push(rec);
    formulas += 1;
  }
  let schemes = 0;
  if (!plan.marksExists && attachPreset(x, plan.y, spec.marksPreset, plan.g.id)) schemes += 1;
  if (!plan.coExists && attachPreset(x, plan.y, spec.coPreset, plan.g.id)) schemes += 1;
  const message = `Created ${plural(examIds.length, 'exam', 'exams')}${skipped.length ? `, skipped ${skipped.length}` : ''}.`;
  return { created: examIds.length, skipped, formulas, schemes, examIds, message, duplicate: false };
}

export function applyPack(x: ExamX, input: ExamPackApplyInputDto): ExamPackResultDto {
  needNoLock(x);
  const g = packGate(x, input?.groupId);
  const { db, school } = x;
  if (input.clientRequestId) {
    const dup = db.exams.filter((e) => e.schoolId === school.id && e.requestId === input.clientRequestId);
    if (dup.length) return { created: dup.length, skipped: [], formulas: 0, schemes: 0, examIds: dup.map((e) => e.id), message: `Created ${plural(dup.length, 'exam', 'exams')}.`, duplicate: true };
  }
  const y = yearOrThrow(db, school.id, input.yearId);
  needYearOpen(y);
  const plan = planPack(x, g, y);
  if (!plan.spec) throw fail(409, 'NO_PACK', EXAM_TEXTS.noPack);
  const nothing = plan.exams.every((e) => e.action === 'skip') && plan.formulas.every((f) => f.action === 'exists') && plan.marksExists && plan.coExists;
  if (nothing) {
    throw fail(409, 'ALREADY_EXISTS', 'The starter list is already set up for this group.', undefined, { skipped: plan.exams.map((e) => ({ name: e.spec.name, reason: e.reason ?? 'Already exists.' })) });
  }
  const r = writePack(x, plan, input.clientRequestId);
  audit(x, 'exam_pack_applied', `${g.name} (${plan.spec.sourceText}) in ${y.name}: ${r.created} exams, ${r.formulas} formulas, ${r.schemes} scales, ${r.skipped.length} skipped`);
  return r;
}

export { planPack };

/* ---------- copy from last year ---------- */

interface CopyMaps {
  src: AcademicYearRecord;
  target: AcademicYearRecord;
  srcClasses: ClassRecord[];
  targetClasses: ClassRecord[];
}

const mapClass = (m: CopyMaps, srcId: string): ClassRecord | undefined => {
  const s = m.srcClasses.find((c) => c.id === srcId);
  return s ? m.targetClasses.find((c) => c.board === s.board && c.key === s.key) : undefined;
};

const mapTerm = (m: CopyMaps, termId: string | null): string | null | undefined => {
  if (termId === null) return null;
  const i = m.src.terms.findIndex((t) => t.id === termId);
  return i < 0 ? undefined : m.target.terms[i]?.id;
};

interface CopyPlan {
  maps: CopyMaps;
  exams: { e: ExamRecord; classes: ClassRecord[]; skip: string | null }[];
}

function planCopy(x: ExamX, src: AcademicYearRecord, target: AcademicYearRecord): CopyPlan {
  const { db, school } = x;
  const maps: CopyMaps = { src, target, srcClasses: classesOfYear(db, school.id, src.id), targetClasses: classesOfYear(db, school.id, target.id) };
  const have = examsOf(db, school.id, target.id);
  const exams = examsOf(db, school.id, src.id).map((e) => {
    const g = groupById(db, school.id, e.groupId);
    if (!g || !inScope(x.acc, g.id)) return { e, classes: [], skip: EXAM_TEXTS.outOfScope };
    if (mapTerm(maps, e.termId) === undefined || mapTerm(maps, e.termId) === null) return { e, classes: [], skip: 'This year has one term.' };
    const classes = e.classIds.map((cid) => mapClass(maps, cid)).filter((c): c is ClassRecord => !!c);
    if (classes.length === 0) {
      const first = maps.srcClasses.find((c) => c.id === e.classIds[0]);
      return { e, classes: [], skip: `${first ? classLabel(first, maps.srcClasses) : 'The class'} does not exist in ${target.name}.` };
    }
    const clash = classes.find((c) => have.some((v) => lc(v.name) === lc(e.name) && v.classIds.includes(c.id)));
    if (clash) return { e, classes, skip: EXAM_TEXTS.examExists(e.name, classLabel(clash, maps.targetClasses)) };
    return { e, classes, skip: null };
  });
  return { maps, exams };
}

export function copySources(x: ExamX, targetYearId: string | undefined): ExamCopySourcesDto {
  if (!x.acc.write) throw readOnlyError(x);
  const { db, school } = x;
  const target = yearOrThrow(db, school.id, targetYearId);
  const sources: ExamCopySourceDto[] = [];
  for (const src of [...yearsOf(db, school.id)].filter((y) => y.id !== target.id).sort((a, b) => b.start.localeCompare(a.start))) {
    const srcExams = examsOf(db, school.id, src.id);
    if (srcExams.length === 0) continue;
    const plan = planCopy(x, src, target);
    const usedClassIds = [...new Set(srcExams.flatMap((e) => e.classIds))];
    const classes = usedClassIds
      .map((cid) => plan.maps.srcClasses.find((c) => c.id === cid))
      .filter((c): c is ClassRecord => !!c)
      .map((c) => ({ from: classLabel(c, plan.maps.srcClasses), to: ((): string | null => { const t = mapClass(plan.maps, c.id); return t ? classLabel(t, plan.maps.targetClasses) : null; })() }));
    const canWrite = writeBlock(x, target);
    const fresh = plan.exams.filter((p) => p.skip === null).length;
    sources.push({
      yearId: src.id,
      name: src.name,
      status: src.status,
      exams: srcExams.length,
      groups: new Set(srcExams.map((e) => e.groupId)).size,
      schemes: schemesOf(db, school.id, src.id).length,
      formulas: db.termFormulas.filter((f) => f.schoolId === school.id && f.yearId === src.id).length,
      classes,
      terms: src.terms.map((t, i) => ({ from: t.name, to: target.terms[i]?.name ?? null })),
      canCopy: !canWrite && fresh > 0,
      reason: canWrite ?? (fresh > 0 ? null : 'This year already has every one of these exams.'),
    });
  }
  return { targetYear: yearChoices(db, school.id).find((y) => y.id === target.id) as ExamCopySourcesDto['targetYear'], sources, emptyText: sources.length ? null : EXAM_TEXTS.noSourceYear };
}

export function copyFromYear(x: ExamX, input: ExamCopyInputDto): ExamCopyResultDto {
  if (!x.acc.write) throw readOnlyError(x);
  needNoLock(x);
  const { db, school } = x;
  if (input?.clientRequestId) {
    const dup = db.exams.filter((e) => e.schoolId === school.id && e.requestId === input.clientRequestId);
    if (dup.length) return { created: dup.length, skipped: [], groups: new Set(dup.map((e) => e.groupId)).size, schemes: 0, formulas: 0, message: `Created ${plural(dup.length, 'exam', 'exams')}.`, duplicate: true };
  }
  if (typeof input?.sourceYearId === 'string' && input.sourceYearId === input.targetYearId) throw invalid('sourceYearId', 'Choose two different years.', 'SAME_YEAR');
  const target = yearsOf(db, school.id).find((y) => y.id === input?.targetYearId);
  if (!target) throw fail(404, 'NOT_FOUND', 'This academic year was not found.');
  needYearOpen(target);
  const src = yearsOf(db, school.id).find((y) => y.id === input.sourceYearId);
  if (!src || examsOf(db, school.id, src.id).length === 0) throw fail(409, 'NO_SOURCE_YEAR', EXAM_TEXTS.noSourceYear);
  if (!yearEditable(target)) throw fail(409, 'YEAR_CLOSED', EXAM_TEXTS.yearClosed(target.name));
  const plan = planCopy(x, src, target);
  const skipped: ExamSkippedDto[] = [];
  const createdGroups = new Set<string>();
  const newByName = new Map<string, string>();
  let created = 0;
  for (const p of plan.exams) {
    if (p.skip) {
      skipped.push({ name: p.e.name, reason: p.skip });
      continue;
    }
    const e = p.e;
    const termId = mapTerm(plan.maps, e.termId) as string;
    const papers = e.papers
      .filter((pp) => p.classes.some((c) => c.id === mapClass(plan.maps, pp.classId)?.id))
      .flatMap((pp) => {
        const tc = mapClass(plan.maps, pp.classId) as ClassRecord;
        const taught = db.classSubjects.some((cs) => cs.yearId === target.id && cs.classId === tc.id && cs.stream === pp.stream && cs.subjectId === pp.subjectId);
        if (!taught) {
          skipped.push({ name: `${e.name}: ${db.subjects.find((s) => s.id === pp.subjectId)?.name ?? 'Subject'}`, reason: `Subject not taught in ${classLabel(tc, plan.maps.targetClasses)} this year.` });
          return [];
        }
        return [{ id: id('exp'), classId: tc.id, stream: pp.stream, subjectId: pp.subjectId, kind: pp.kind, alsoMarks: pp.alsoMarks, max: pp.max, countsInTerm: pp.countsInTerm, components: pp.components.map((c) => ({ ...c, id: id('exc') })) }];
      });
    const rec: ExamRecord = {
      id: id('exm'),
      schoolId: school.id,
      yearId: target.id,
      name: e.name,
      type: e.type,
      termId,
      groupId: e.groupId,
      classIds: p.classes.map((c) => c.id),
      from: null,
      to: null,
      defaultMax: e.defaultMax,
      papers,
      source: { kind: 'copy', text: `Copied from ${src.name} ${e.name}` },
      ...(input.clientRequestId ? { requestId: input.clientRequestId } : {}),
      createdBy: x.person.id,
      createdAt: x.now,
      updatedBy: x.person.id,
      updatedAt: x.now,
    };
    db.exams.push(rec);
    newByName.set(`${rec.groupId}|${termId}|${lc(rec.name)}`, rec.id);
    createdGroups.add(rec.groupId);
    created += 1;
  }
  // scales: Draft again, attached to the same groups that have no scale of that use yet
  let schemes = 0;
  for (const s of schemesOf(db, school.id, src.id)) {
    if (schemesOf(db, school.id, target.id).some((v) => lc(v.name) === lc(s.name))) {
      skipped.push({ name: s.name, reason: 'Already exists.' });
      continue;
    }
    const groups = s.groupIds.filter((gid) => inScope(x.acc, gid));
    if (x.acc.scope !== 'all' && (groups.length === 0 || groups.length < s.groupIds.length)) {
      skipped.push({ name: s.name, reason: EXAM_TEXTS.outOfScope });
      continue;
    }
    const co = s.type === 'co_scholastic';
    const free = groups.filter((gid) => !schemesOf(db, school.id, target.id).some((v) => (v.type === 'co_scholastic') === co && v.groupIds.includes(gid)));
    db.gradingSchemes.push({
      id: id('grs'),
      schoolId: school.id,
      yearId: target.id,
      name: s.name,
      type: s.type,
      bands: s.bands.map((b) => ({ ...b })),
      passMark: s.passMark,
      groupIds: free,
      source: s.source.presetKey ? { kind: s.source.kind, presetKey: s.source.presetKey } : { kind: s.source.kind },
      version: 1,
      status: 'draft',
      createdBy: x.person.id,
      createdAt: x.now,
      updatedBy: x.person.id,
      updatedAt: x.now,
    });
    schemes += 1;
  }
  // formulas: Draft again, lines that name an exam are re-pointed to the copied exam by name
  let formulas = 0;
  const findExam = (groupId: string, termId: string, name: string): string | undefined =>
    newByName.get(`${groupId}|${termId}|${lc(name)}`) ?? examsOf(db, school.id, target.id).find((v) => v.groupId === groupId && v.termId === termId && lc(v.name) === lc(name))?.id;
  for (const f of db.termFormulas.filter((v) => v.schoolId === school.id && v.yearId === src.id)) {
    const g = groupById(db, school.id, f.groupId);
    if (!g) continue;
    if (!inScope(x.acc, g.id)) {
      skipped.push({ name: `${g.name} formula`, reason: EXAM_TEXTS.outOfScope });
      continue;
    }
    const termId = mapTerm(plan.maps, f.termId);
    if (termId === undefined || (f.kind === 'year' && target.terms.length < 2)) continue;
    if (formulaOf(db, school.id, target.id, f.groupId, f.kind, termId)) continue;
    const lines: TermFormulaLineRecord[] = [];
    for (const l of f.lines) {
      const s = l.source;
      if (s.kind === 'type_set') lines.push({ ...l, id: id('frl') });
      else if (s.kind === 'term') {
        const t = mapTerm(plan.maps, s.termId);
        if (t) lines.push({ ...l, id: id('frl'), source: { kind: 'term', termId: t } });
      } else {
        const srcExam = db.exams.find((v) => v.id === s.examId);
        const to = srcExam && termId ? findExam(f.groupId, termId, srcExam.name) : undefined;
        if (to) lines.push({ ...l, id: id('frl'), source: s.kind === 'exam' ? { kind: 'exam', examId: to } : { kind: 'component', examId: to, componentName: s.componentName } });
      }
    }
    db.termFormulas.push({ id: id('frm'), schoolId: school.id, yearId: target.id, groupId: f.groupId, kind: f.kind, termId, termTotal: f.termTotal, roundTo: f.roundTo, lines, status: 'draft', version: 1, updatedBy: x.person.id, updatedAt: x.now });
    formulas += 1;
  }
  if (created + schemes + formulas === 0) throw fail(409, 'NOTHING_TO_COPY', 'There is nothing new to copy.', undefined, { skipped });
  const first = skipped[0];
  const tail = skipped.length ? ` Skipped ${skipped.length}: ${first ? `${first.reason}` : ''}${skipped.length > 1 ? ` and ${skipped.length - 1} more` : ''}` : '';
  const message = `Created ${plural(created, 'exam', 'exams')}, ${plural(schemes, 'scale', 'scales')} and ${plural(formulas, 'formula', 'formulas')}.${tail}`;
  audit(x, 'exam_copied', `${src.name} to ${target.name}: ${created} exams, ${schemes} scales, ${formulas} formulas, ${skipped.length} skipped`);
  return { created, skipped, groups: createdGroups.size, schemes, formulas, message, duplicate: false };
}

