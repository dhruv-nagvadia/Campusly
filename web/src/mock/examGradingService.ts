import type {
  ExamProblemDto,
  GradingBandDto,
  GradingCreateInputDto,
  GradingDeleteResultDto,
  GradingGroupDto,
  GradingListDto,
  GradingPresetDto,
  GradingReadyResultDto,
  GradingSaveInputDto,
  GradingSaveResultDto,
  GradingSchemeDto,
} from '@/api/dto/exams';
import {
  EXAM_TEXTS,
  GRADE_DESCRIPTION_MAX,
  GRADE_LABEL_MAX,
  GRADE_POINT_MAX,
  GRADING_CHANGE_REASON_MAX,
  GRADING_CHANGE_REASON_MIN,
  GRADING_NAME_MAX,
  GRADING_PRESETS,
  GRADING_PRESET_KEYS,
  GRADING_TYPES,
  GRADING_TYPE_LABELS,
  PASS_MARK_DEFAULT,
  type GradingPresetKey,
  type GradingType,
} from '@/domain/exams';
import { bandBelowPass, checkBands, hasPassMark, hasRanges, sortBands } from '@/domain/examGrading';
import { id } from '@/lib/ids';
import type { AcademicYearRecord, ExamGroupRecord, GradingBandRecord, GradingSchemeRecord } from './db';
import {
  audit,
  coSchemeOf,
  fail,
  groupById,
  groupClassText,
  groupInUse,
  groupsOf,
  invalid,
  marksSchemeOf,
  needNoLock,
  needPrincipal,
  needSetupRead,
  needYearOpen,
  principalBlock,
  reasonOf,
  schemeInUse,
  schemesOf,
  tellExamCell,
  yearChoices,
  yearDto,
  yearOrThrow,
  type ExamX,
} from './examCore';
import { notFound } from './http';

/**
 * Grading scales (Flow 15a-1, EX21 to EX27): the list with the groups and the starter scales, add, change (Draft again unless in use), delete and
 * Ready. Overlaps refuse a save; gaps and the like only come back as problems and block Ready (EXD7). A scale owns the groups it is attached to (EXD6).
 */

const usesCo = (type: GradingType): boolean => type === 'co_scholastic';

function bandDtos(bands: readonly GradingBandRecord[], passMark: number | null): GradingBandDto[] {
  return bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description, belowPass: bandBelowPass(b, passMark) }));
}

function presetName(key: GradingPresetKey): string {
  return GRADING_PRESETS[key].name;
}

function schemeDto(x: ExamX, y: AcademicYearRecord, s: GradingSchemeRecord): GradingSchemeDto {
  const { db } = x;
  const inUse = schemeInUse(db, s);
  const block = principalBlock(x, EXAM_TEXTS.principalOnlyGrading, y);
  const groups = s.groupIds.map((gid) => groupById(db, s.schoolId, gid)).filter((g): g is ExamGroupRecord => !!g);
  const names = groups.map((g) => g.name).join(', ');
  return {
    id: s.id,
    name: s.name,
    type: s.type,
    bands: bandDtos(s.bands, s.passMark),
    passMark: s.passMark,
    groups: groups.map((g) => ({ id: g.id, name: g.name })),
    source: { kind: s.source.kind, presetKey: s.source.presetKey ?? null, text: s.source.kind === 'preset' && s.source.presetKey ? `Starter list: ${presetName(s.source.presetKey)}` : 'Made by this school' },
    version: s.version,
    status: s.status,
    readyBy: s.readyBy ? (db.people.find((p) => p.id === s.readyBy)?.name ?? null) : null,
    readyAt: s.readyAt ?? null,
    inUse,
    inUseText: inUse ? `Marks entry has started for ${names || 'an exam of this scale'}. A change needs a reason and is logged.` : null,
    problems: checkBands(s.type, s.bands, s.passMark).problems,
    updatedBy: db.people.find((p) => p.id === s.updatedBy)?.name ?? '',
    updatedAt: s.updatedAt,
    can: { edit: !block, ready: !block && s.status === 'draft', delete: !block && s.status === 'draft' && s.groupIds.length === 0 },
    readOnlyReason: block,
  };
}

export function gradingList(x: ExamX, yearId: string | undefined): GradingListDto {
  needSetupRead(x);
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, yearId);
  const schemes = schemesOf(db, school.id, y.id);
  const groups: GradingGroupDto[] = groupsOf(db, school.id).map((g) => {
    const m = marksSchemeOf(db, school.id, y.id, g.id);
    const c = coSchemeOf(db, school.id, y.id, g.id);
    return { id: g.id, name: g.name, board: g.board, classText: groupClassText(db, g), noFormalExams: g.noFormalExams, schemeId: m?.id ?? null, schemeName: m?.name ?? null, coSchemeId: c?.id ?? null, coSchemeName: c?.name ?? null };
  });
  const presets: GradingPresetDto[] = GRADING_PRESET_KEYS.map((k) => {
    const p = GRADING_PRESETS[k];
    return { key: k, name: p.name, type: p.type, passMark: p.passMark, bands: bandDtos(p.bands, p.passMark), note: p.note, added: schemes.some((s) => s.source.presetKey === k) };
  });
  const block = principalBlock(x, EXAM_TEXTS.principalOnlyGrading, y);
  return {
    year: yearDto(y),
    years: yearChoices(db, school.id),
    schemes: schemes.sort((a, b) => a.name.localeCompare(b.name)).map((s) => schemeDto(x, y, s)),
    groups,
    presets,
    limits: { nameMax: GRADING_NAME_MAX, labelMax: GRADE_LABEL_MAX, descriptionMax: GRADE_DESCRIPTION_MAX, pointMax: GRADE_POINT_MAX, reasonMin: GRADING_CHANGE_REASON_MIN, reasonMax: GRADING_CHANGE_REASON_MAX },
    can: { create: !block, edit: !block, ready: !block },
    readOnlyReason: block,
  };
}

/* ---------- checking an input ---------- */

interface Checked {
  name: string;
  type: GradingType;
  bands: GradingBandRecord[];
  passMark: number | null;
  groupIds: string[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function checkScheme(x: ExamX, y: AcademicYearRecord, input: GradingSaveInputDto, selfId: string | null): Checked {
  const { db, school } = x;
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > GRADING_NAME_MAX) throw invalid('name', `Enter a name of 1 to ${GRADING_NAME_MAX} characters.`);
  if (schemesOf(db, school.id, y.id).some((s) => s.id !== selfId && s.name.toLowerCase() === name.toLowerCase())) {
    throw fail(409, 'GRADING_EXISTS', `${name} already exists for ${y.name}.`, { name: `${name} already exists for ${y.name}.` });
  }
  if (!GRADING_TYPES.includes(input.type)) throw invalid('type', 'Choose a type of scale.');
  const type = input.type;
  const rawBands = Array.isArray(input.bands) ? input.bands : [];
  const bands: GradingBandRecord[] = type === 'percentage' ? [] : rawBands.map((rb, i) => {
    const b = (isRecord(rb) ? rb : {}) as Record<string, unknown>;
    const f = (n: string): string => `bands.${i}.${n}`;
    const label = typeof b.label === 'string' ? b.label.trim() : '';
    if (label.length < 1 || label.length > GRADE_LABEL_MAX) throw invalid(f('label'), `Enter a grade of 1 to ${GRADE_LABEL_MAX} characters.`);
    const description = typeof b.description === 'string' ? b.description.trim() : '';
    if (description.length > GRADE_DESCRIPTION_MAX) throw invalid(f('description'), `Use ${GRADE_DESCRIPTION_MAX} characters or fewer.`);
    let from: number | null = null;
    let to: number | null = null;
    if (hasRanges(type)) {
      if (typeof b.from !== 'number' || !Number.isInteger(b.from) || b.from < 0 || b.from > 100) throw invalid(f('from'), 'Enter a whole percent from 0 to 100.');
      if (typeof b.to !== 'number' || !Number.isInteger(b.to) || b.to < 0 || b.to > 100) throw invalid(f('to'), 'Enter a whole percent from 0 to 100.');
      if (b.from > b.to) throw invalid(f('to'), 'The upper limit cannot be below the lower limit.');
      from = b.from;
      to = b.to;
    }
    let point: number | null = null;
    if (b.point !== null && b.point !== undefined) {
      if (typeof b.point !== 'number' || b.point < 0 || b.point > GRADE_POINT_MAX || Math.abs(b.point * 10 - Math.round(b.point * 10)) > 1e-9) throw invalid(f('point'), `Enter a grade point from 0 to ${GRADE_POINT_MAX}.`);
      point = b.point;
    } else if (type === 'cgpa') throw invalid(f('point'), 'Every band of a CGPA scale needs a grade point.');
    return { label, from, to, point, description };
  });
  const labels = new Set<string>();
  bands.forEach((b, i) => {
    if (labels.has(b.label.toLowerCase())) throw invalid(`bands.${i}.label`, `${b.label} is used twice.`);
    labels.add(b.label.toLowerCase());
  });
  const countProblem = checkBands(type, bands, null).problems.find((p) => p.code === 'BANDS_COUNT');
  if (countProblem) throw fail(400, 'BANDS_COUNT', countProblem.message, { bands: countProblem.message });
  let passMark: number | null = null;
  if (hasPassMark(type)) {
    const pm = input.passMark === null || input.passMark === undefined ? PASS_MARK_DEFAULT : input.passMark;
    if (typeof pm !== 'number' || !Number.isInteger(pm) || pm < 0 || pm > 100) throw invalid('passMark', 'Enter a whole number from 0 to 100.', 'PASS_MARK_RANGE');
    passMark = pm;
  }
  const sorted = sortBands(type, bands);
  const check = checkBands(type, sorted, passMark);
  if (check.overlap) throw fail(400, 'BANDS_OVERLAP', EXAM_TEXTS.bandsOverlap(check.overlap.a, check.overlap.b), { bands: EXAM_TEXTS.bandsOverlap(check.overlap.a, check.overlap.b) }, { a: check.overlap.a, b: check.overlap.b });
  const gids = Array.isArray(input.groupIds) ? input.groupIds : [];
  const groupIds = [...new Set(gids)];
  for (const gid of groupIds) {
    const g = typeof gid === 'string' ? groupById(db, school.id, gid) : undefined;
    if (!g) throw invalid('groupIds', 'Choose exam groups of this school.');
    if (g.noFormalExams) throw invalid('groupIds', EXAM_TEXTS.noExamsForClass(g.name));
  }
  return { name, type, bands: sorted, passMark, groupIds };
}

const sameShape = (s: { type: GradingType; bands: readonly GradingBandRecord[]; passMark: number | null }, c: Checked): boolean =>
  s.type === c.type && s.passMark === c.passMark && JSON.stringify(s.bands) === JSON.stringify(c.bands);

/** Attaches the groups to a scale: a group that had another scale of the same use moves (EX25). A group with marks entry started cannot move. */
function attach(x: ExamX, y: AcademicYearRecord, s: GradingSchemeRecord, groupIds: readonly string[]): void {
  const { db, school } = x;
  const before = new Set(s.groupIds);
  for (const gid of groupIds) {
    if (before.has(gid)) continue;
    const other = schemesOf(db, school.id, y.id).find((o) => o.id !== s.id && usesCo(o.type) === usesCo(s.type) && o.groupIds.includes(gid));
    if (other && groupInUse(db, school.id, y.id, gid)) throw fail(409, 'SETUP_LOCKED', EXAM_TEXTS.setupLocked);
  }
  for (const gid of before) {
    if (!groupIds.includes(gid) && groupInUse(db, school.id, y.id, gid)) throw fail(409, 'SETUP_LOCKED', EXAM_TEXTS.setupLocked);
  }
  for (const gid of groupIds) {
    for (const o of schemesOf(db, school.id, y.id)) {
      if (o.id !== s.id && usesCo(o.type) === usesCo(s.type)) o.groupIds = o.groupIds.filter((v) => v !== gid);
    }
  }
  s.groupIds = [...groupIds];
}

/** Adds a scale made from a starter (or the existing one made from it) to a group; used by the pack. Returns true when a new scale was made. */
export function attachPreset(x: ExamX, y: AcademicYearRecord, key: GradingPresetKey, groupId: string): boolean {
  const { db, school } = x;
  const p = GRADING_PRESETS[key];
  let s = schemesOf(db, school.id, y.id).find((v) => v.source.presetKey === key);
  let created = false;
  if (!s) {
    s = {
      id: id('grs'),
      schoolId: school.id,
      yearId: y.id,
      name: p.name,
      type: p.type,
      bands: p.bands.map((b) => ({ label: b.label, from: b.from, to: b.to, point: b.point, description: b.description })),
      passMark: p.passMark,
      groupIds: [],
      source: { kind: 'preset', presetKey: key },
      version: 1,
      status: 'draft',
      createdBy: x.person.id,
      createdAt: x.now,
      updatedBy: x.person.id,
      updatedAt: x.now,
    };
    db.gradingSchemes.push(s);
    created = true;
  }
  if (!s.groupIds.includes(groupId)) {
    for (const o of schemesOf(db, school.id, y.id)) {
      if (o.id !== s.id && usesCo(o.type) === usesCo(s.type)) o.groupIds = o.groupIds.filter((v) => v !== groupId);
    }
    s.groupIds = [...s.groupIds, groupId];
  }
  return created;
}

/* ---------- writes ---------- */

const telGroups = (x: ExamX, groupIds: readonly string[], text: (g: ExamGroupRecord) => string): void => {
  const sent = new Set<string>();
  for (const gid of groupIds) {
    const g = groupById(x.db, x.school.id, gid);
    if (!g || sent.has(gid)) continue;
    sent.add(gid);
    tellExamCell(x, gid, text(g));
  }
};

export function createScheme(x: ExamX, input: GradingCreateInputDto): GradingSaveResultDto {
  needNoLock(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlyGrading);
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, input.yearId);
  needYearOpen(y);
  if (input.clientRequestId) {
    const dup = db.gradingSchemes.find((s) => s.schoolId === school.id && s.requestId === input.clientRequestId);
    if (dup) return { id: dup.id, status: dup.status, problems: checkBands(dup.type, dup.bands, dup.passMark).problems, message: 'Scale added.', duplicate: true };
  }
  let body = input;
  const key = input.presetKey;
  if (key !== undefined) {
    const p = GRADING_PRESETS[key];
    if (!p) throw invalid('presetKey', 'Choose a starter scale from the list.');
    const given = Array.isArray(input.bands) && input.bands.length > 0;
    body = given
      ? input
      : { ...input, name: typeof input.name === 'string' && input.name.trim() ? input.name : p.name, type: p.type, passMark: p.passMark, bands: p.bands.map((b) => ({ ...b })) };
  }
  const c = checkScheme(x, y, body, null);
  const s: GradingSchemeRecord = {
    id: id('grs'),
    schoolId: school.id,
    yearId: y.id,
    name: c.name,
    type: c.type,
    bands: c.bands,
    passMark: c.passMark,
    groupIds: [],
    source: key !== undefined ? { kind: 'preset', presetKey: key } : { kind: 'own' },
    version: 1,
    status: 'draft',
    ...(input.clientRequestId ? { requestId: input.clientRequestId } : {}),
    createdBy: x.person.id,
    createdAt: x.now,
    updatedBy: x.person.id,
    updatedAt: x.now,
  };
  attach(x, y, s, c.groupIds);
  db.gradingSchemes.push(s);
  audit(x, 'grading_created', `${s.name} (${GRADING_TYPE_LABELS[s.type]}) for ${y.name}, ${s.bands.length} bands, pass ${s.passMark ?? 'none'}, groups ${s.groupIds.length}`);
  return { id: s.id, status: s.status, problems: checkBands(s.type, s.bands, s.passMark).problems, message: 'Scale added as a Draft.', duplicate: false };
}

function schemeOrThrow(x: ExamX, schemeId: string | undefined): { s: GradingSchemeRecord; y: AcademicYearRecord } {
  const s = x.db.gradingSchemes.find((v) => v.id === schemeId && v.schoolId === x.school.id);
  const y = s && x.db.academicYears.find((v) => v.id === s.yearId);
  if (!s || !y) throw notFound('This grading scale was not found.');
  return { s, y };
}

export function saveScheme(x: ExamX, schemeId: string | undefined, input: GradingSaveInputDto): GradingSaveResultDto {
  needSetupRead(x);
  const { s, y } = schemeOrThrow(x, schemeId);
  needNoLock(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlyGrading);
  needYearOpen(y);
  const c = checkScheme(x, y, input, s.id);
  const changed = !sameShape(s, c);
  const inUse = schemeInUse(x.db, s);
  const reason = changed && inUse ? reasonOf(input.reason, GRADING_CHANGE_REASON_MIN, GRADING_CHANGE_REASON_MAX) : '';
  const oldGroups = [...s.groupIds];
  attach(x, y, s, c.groupIds);
  const before = `${s.name}, ${s.type}, pass ${s.passMark ?? 'none'}, ${s.bands.map((b) => `${b.label} ${b.from ?? ''}-${b.to ?? ''}`).join('; ')}`;
  s.name = c.name;
  let message = 'Scale saved.';
  if (changed) {
    s.type = c.type;
    s.bands = c.bands;
    s.passMark = c.passMark;
    s.version += 1;
    if (inUse) {
      audit(x, 'grading_changed_after_marks', `${s.name}: ${reason}. Before: ${before}`);
      telGroups(x, s.groupIds, (g) => `The grading scale of ${g.name} changed: ${reason}.`);
      message = 'Scale changed. It stays Ready.';
    } else {
      if (s.status === 'ready') {
        s.status = 'draft';
        delete s.readyBy;
        delete s.readyAt;
        message = 'Scale saved. It is a Draft again: mark it Ready when it is right.';
      }
      audit(x, 'grading_changed', `${s.name}. Before: ${before}`);
    }
  } else if (oldGroups.join() !== s.groupIds.join()) audit(x, 'grading_changed', `${s.name}: groups changed`);
  s.updatedBy = x.person.id;
  s.updatedAt = x.now;
  return { id: s.id, status: s.status, problems: checkBands(s.type, s.bands, s.passMark).problems, message, duplicate: false };
}

export function deleteScheme(x: ExamX, schemeId: string | undefined): GradingDeleteResultDto {
  needSetupRead(x);
  const { s, y } = schemeOrThrow(x, schemeId);
  needNoLock(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlyGrading);
  needYearOpen(y);
  if (s.groupIds.length > 0) throw fail(409, 'SCHEME_ATTACHED', EXAM_TEXTS.gradingAttached);
  if (s.status !== 'draft') throw fail(409, 'NOT_DELETABLE', EXAM_TEXTS.notDeletableScale);
  x.db.gradingSchemes.splice(x.db.gradingSchemes.indexOf(s), 1);
  audit(x, 'grading_deleted', `${s.name} for ${y.name}`);
  return { message: 'Scale deleted.' };
}

export function markSchemeReady(x: ExamX, schemeId: string | undefined): GradingReadyResultDto {
  needSetupRead(x);
  const { s, y } = schemeOrThrow(x, schemeId);
  needNoLock(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlyReady);
  needYearOpen(y);
  if (s.status === 'ready') return { id: s.id, message: EXAM_TEXTS.readyScheme };
  const problems: ExamProblemDto[] = checkBands(s.type, s.bands, s.passMark).problems;
  if (problems.length) throw fail(409, 'BANDS_INCOMPLETE', EXAM_TEXTS.bandsIncomplete, undefined, { problems });
  s.status = 'ready';
  s.readyBy = x.person.id;
  s.readyAt = x.now;
  s.updatedBy = x.person.id;
  s.updatedAt = x.now;
  audit(x, 'grading_ready', `${s.name} version ${s.version}`);
  return { id: s.id, message: EXAM_TEXTS.readyScheme };
}
