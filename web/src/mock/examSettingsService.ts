import type {
  ExamCellMemberDto,
  ExamGroupDto,
  ExamGroupsDto,
  ExamGroupsInputDto,
  ExamGroupsSaveResultDto,
  ExamSettingsDto,
  ExamSettingsInputDto,
  ExamSettingsSaveResultDto,
} from '@/api/dto/exams';
import { roleLabel } from './circularAccess';
import {
  EXAM_CELL_MEMBERS_MAX,
  EXAM_GROUPS_MAX,
  EXAM_GROUP_NAME_MAX,
  EXAM_TEXTS,
  HALL_TICKET_INSTRUCTIONS_MAX,
  INVIGILATORS_MAX,
  INVIGILATORS_MIN,
  MIX_MODES,
  NOTICE_DAYS_MAX,
  NOTICE_DAYS_MIN,
  NOTICE_MODES,
  REMINDER_TIME_MAX,
  REMINDER_TIME_MIN,
  REPORTING_MINUTES_MAX,
  REPORTING_MINUTES_MIN,
  ROUND_TO_VALUES,
  SEAT_MODES,
  type ExamSettingsValues,
} from '@/domain/exams';
import { examSettingsPreview, quietHoursText, reminderProblem } from '@/domain/examGrading';
import { BOARDS, CLASS_KEYS, CLASS_LABELS, LEADER_ROLE_LABELS, classIndex, classesOf, scopeLabel, type Board, type ClassKey } from '@/domain/school';
import { id } from '@/lib/ids';
import type { ExamGroupRecord, MockDb, SchoolRecord } from './db';
import { rulesOf } from './communicationDelivery';
import {
  audit,
  classDtos,
  coSchemeOf,
  examsOf,
  fail,
  groupClassText,
  groupsOf,
  groupReadiness,
  invalid,
  marksSchemeOf,
  needNoLock,
  needPrincipal,
  needSetupRead,
  principalBlock,
  settingsOf,
  yearChoices,
  yearDto,
  yearOrThrow,
  type ExamX,
} from './examCore';

/**
 * Exam settings, the exam cell members and the exam groups (Flow 15a-1, EX35 to EX38). Settings and groups belong to the school, not to a year
 * (EXD3), and are saved by two separate calls (EXD22). Only the Principal changes them.
 */

const live = (r: { since: string; until?: string }, today: string): boolean => r.since <= today && (!r.until || r.until > today);
const RIGHTS_ROLES = ['principal', 'vice_principal', 'coordinator', 'section_head'];

/** The role that already makes a person exam cell ("Vice Principal"), or null (ALREADY_EXAM_CELL). */
function cellRoleOf(db: MockDb, school: SchoolRecord, personId: string, today: string): string | null {
  const lead = db.leaders.find((l) => l.schoolId === school.id && l.personId === personId && live(l, today));
  if (lead) return LEADER_ROLE_LABELS[lead.role];
  const a = db.assignments.find((v) => v.schoolId === school.id && v.personId === personId && RIGHTS_ROLES.includes(v.roleKey) && v.startsOn <= today && (!v.endsOn || v.endsOn >= today));
  return a ? roleLabel(a.roleKey) : null;
}

/* ---------- settings ---------- */

function memberDtos(db: MockDb, school: SchoolRecord): ExamCellMemberDto[] {
  const rec = db.examSettings.find((r) => r.schoolId === school.id);
  const groups = groupsOf(db, school.id);
  return (rec?.members ?? []).flatMap((m) => {
    const st = db.staff.find((s) => s.id === m.staffId);
    const person = st && db.people.find((p) => p.id === st.personId);
    if (!st || !person || st.status === 'left') return [];
    const chosen = groups.filter((g) => m.scope.groupIds.includes(g.id));
    return [
      {
        staffId: st.id,
        name: person.name,
        designation: db.designations.find((d) => d.id === st.designationId)?.name ?? '',
        scope: { kind: m.scope.kind, groupIds: m.scope.kind === 'whole' ? [] : chosen.map((g) => g.id) },
        scopeText: m.scope.kind === 'whole' ? 'Whole school' : chosen.map((g) => groupClassText(db, g)).join(', '),
      },
    ];
  });
}

export function settingsDto(x: ExamX): ExamSettingsDto {
  needSetupRead(x);
  const { db, school } = x;
  const rec = db.examSettings.find((r) => r.schoolId === school.id);
  const values = settingsOf(db, school.id);
  const rules = rulesOf(db, school.id);
  const leaders = db.leaders
    .filter((l) => l.schoolId === school.id && live(l, x.today))
    .map((l) => ({ name: db.people.find((p) => p.id === l.personId)?.name ?? '', roleText: LEADER_ROLE_LABELS[l.role], scopeText: scopeLabel(l.scope) }))
    .filter((l) => l.name);
  const staffChoices = db.staff
    .filter((s) => s.schoolId === school.id && s.status !== 'left')
    .map((s) => ({ staffId: s.id, name: db.people.find((p) => p.id === s.personId)?.name ?? s.id, designation: db.designations.find((d) => d.id === s.designationId)?.name ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 500);
  const block = principalBlock(x, EXAM_TEXTS.principalOnlySettings);
  return {
    settings: values,
    members: memberDtos(db, school),
    leaders,
    staffChoices,
    groups: groupsOf(db, school.id).map((g) => ({ id: g.id, name: g.name })),
    preview: examSettingsPreview(values),
    quietHoursText: quietHoursText(rules.quietFrom, rules.quietTo),
    saved: !!rec,
    updatedBy: rec ? (db.people.find((p) => p.id === rec.updatedBy)?.name ?? null) : null,
    updatedAt: rec?.updatedAt ?? null,
    limits: {
      noticeDaysMin: NOTICE_DAYS_MIN,
      noticeDaysMax: NOTICE_DAYS_MAX,
      reminderTimeMin: REMINDER_TIME_MIN,
      reminderTimeMax: REMINDER_TIME_MAX,
      reportingMinutesMin: REPORTING_MINUTES_MIN,
      reportingMinutesMax: REPORTING_MINUTES_MAX,
      invigilatorsMin: INVIGILATORS_MIN,
      invigilatorsMax: INVIGILATORS_MAX,
      instructionsMax: HALL_TICKET_INSTRUCTIONS_MAX,
      membersMax: EXAM_CELL_MEMBERS_MAX,
    },
    can: { edit: !block },
    readOnlyReason: block,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const wholeIn = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function checkSettings(x: ExamX, raw: unknown): ExamSettingsValues {
  const s = (isRecord(raw) ? raw : {}) as Record<string, unknown>;
  const f = (n: string): string => `settings.${n}`;
  if (!wholeIn(s.noticeDays, NOTICE_DAYS_MIN, NOTICE_DAYS_MAX)) throw invalid(f('noticeDays'), `Enter a whole number from ${NOTICE_DAYS_MIN} to ${NOTICE_DAYS_MAX}.`);
  if (!NOTICE_MODES.includes(s.noticeMode as never)) throw invalid(f('noticeMode'), 'Choose warn or block.');
  const rules = rulesOf(x.db, x.school.id);
  if (typeof s.reminderTime !== 'string') throw invalid(f('reminderTime'), 'Choose a reminder time.');
  const rp = reminderProblem(s.reminderTime, rules.quietFrom, rules.quietTo);
  if (rp === 'RANGE') throw invalid(f('reminderTime'), `Choose a time between ${REMINDER_TIME_MIN} and ${REMINDER_TIME_MAX}.`);
  if (rp === 'QUIET') throw invalid(f('reminderTime'), EXAM_TEXTS.reminderInQuietHours, 'REMINDER_IN_QUIET_HOURS');
  if (!wholeIn(s.reportingMinutes, REPORTING_MINUTES_MIN, REPORTING_MINUTES_MAX)) throw invalid(f('reportingMinutes'), `Enter a whole number from ${REPORTING_MINUTES_MIN} to ${REPORTING_MINUTES_MAX}.`);
  if (!SEAT_MODES.includes(s.seatMode as never)) throw invalid(f('seatMode'), 'Choose how seats are given.');
  if (!MIX_MODES.includes(s.mixMode as never)) throw invalid(f('mixMode'), 'Choose how classes share a room.');
  if (!wholeIn(s.invigilators, INVIGILATORS_MIN, INVIGILATORS_MAX)) throw invalid(f('invigilators'), `Enter a whole number from ${INVIGILATORS_MIN} to ${INVIGILATORS_MAX}.`);
  for (const k of ['nonTeachingInvigilate', 'hallTicketPhoto', 'hallTicketSignature', 'noClassesDuringExams'] as const) {
    if (typeof s[k] !== 'boolean') throw invalid(f(k), 'Choose yes or no.');
  }
  const instructions = typeof s.hallTicketInstructions === 'string' ? s.hallTicketInstructions.trim() : null;
  if (instructions === null || instructions.length > HALL_TICKET_INSTRUCTIONS_MAX) throw invalid(f('hallTicketInstructions'), `Use ${HALL_TICKET_INSTRUCTIONS_MAX} characters or fewer.`);
  if (!CLASS_KEYS.includes(s.studentFromClass as ClassKey)) throw invalid(f('studentFromClass'), 'Choose a class.');
  if (!ROUND_TO_VALUES.includes(s.roundTo as never)) throw invalid(f('roundTo'), 'Choose whole marks or one decimal.');
  return {
    noticeDays: s.noticeDays,
    noticeMode: s.noticeMode as ExamSettingsValues['noticeMode'],
    reminderTime: s.reminderTime,
    reportingMinutes: s.reportingMinutes,
    seatMode: s.seatMode as ExamSettingsValues['seatMode'],
    mixMode: s.mixMode as ExamSettingsValues['mixMode'],
    invigilators: s.invigilators,
    nonTeachingInvigilate: s.nonTeachingInvigilate as boolean,
    hallTicketPhoto: s.hallTicketPhoto as boolean,
    hallTicketSignature: s.hallTicketSignature as boolean,
    hallTicketInstructions: instructions,
    studentFromClass: s.studentFromClass as ClassKey,
    roundTo: s.roundTo as ExamSettingsValues['roundTo'],
    noClassesDuringExams: s.noClassesDuringExams as boolean,
  };
}

function checkMembers(x: ExamX, raw: unknown): { staffId: string; scope: { kind: 'whole' | 'groups'; groupIds: string[] } }[] {
  const { db, school } = x;
  if (!Array.isArray(raw)) throw invalid('members', 'Send the exam cell members.');
  if (raw.length > EXAM_CELL_MEMBERS_MAX) throw invalid('members', `The exam cell has at most ${EXAM_CELL_MEMBERS_MAX} members.`);
  const groupIds = new Set(groupsOf(db, school.id).map((g) => g.id));
  const seen = new Set<string>();
  return raw.map((rm, i) => {
    const m = (isRecord(rm) ? rm : {}) as Record<string, unknown>;
    const field = `members.${i}.staffId`;
    const st = typeof m.staffId === 'string' ? db.staff.find((s) => s.id === m.staffId && s.schoolId === school.id && s.status !== 'left') : undefined;
    if (!st) throw invalid(field, 'Choose a staff member of this school.');
    if (seen.has(st.id)) throw invalid(field, 'This person is already in the list.');
    seen.add(st.id);
    const person = db.people.find((p) => p.id === st.personId);
    const role = cellRoleOf(db, school, st.personId, x.today);
    if (role) throw invalid(field, `${person?.name ?? 'This person'} already has exam rights as ${role}.`, 'ALREADY_EXAM_CELL');
    const sc = (isRecord(m.scope) ? m.scope : {}) as Record<string, unknown>;
    if (sc.kind === 'whole') return { staffId: st.id, scope: { kind: 'whole' as const, groupIds: [] } };
    const ids = Array.isArray(sc.groupIds) ? [...new Set(sc.groupIds.filter((v): v is string => typeof v === 'string'))] : [];
    if (sc.kind !== 'groups' || ids.length === 0 || ids.some((g) => !groupIds.has(g))) throw invalid(`members.${i}.scope`, 'Choose at least one exam group.');
    return { staffId: st.id, scope: { kind: 'groups' as const, groupIds: ids } };
  });
}

export function saveSettings(x: ExamX, input: ExamSettingsInputDto): ExamSettingsSaveResultDto {
  needNoLock(x);
  needSetupRead(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlySettings);
  const { db, school } = x;
  const values = checkSettings(x, input.settings);
  const members = checkMembers(x, input.members);
  const rec = db.examSettings.find((r) => r.schoolId === school.id);
  const before = JSON.stringify({ values: settingsOf(db, school.id), members: rec?.members ?? [] });
  if (rec) {
    rec.values = values;
    rec.members = members;
    rec.updatedBy = x.person.id;
    rec.updatedAt = x.now;
  } else db.examSettings.push({ schoolId: school.id, values, members, updatedBy: x.person.id, updatedAt: x.now });
  audit(x, 'exam_settings_changed', `Before ${before}. After ${JSON.stringify({ values, members })}`);
  return { message: 'Exam settings saved.', preview: examSettingsPreview(values) };
}

/* ---------- groups ---------- */

export function groupsDto(x: ExamX, yearId: string | undefined): ExamGroupsDto {
  needSetupRead(x);
  const { db, school } = x;
  const y = yearOrThrow(db, school.id, yearId);
  const groups: ExamGroupDto[] = groupsOf(db, school.id).map((g) => {
    const m = marksSchemeOf(db, school.id, y.id, g.id);
    const c = coSchemeOf(db, school.id, y.id, g.id);
    return {
      id: g.id,
      name: g.name,
      board: g.board,
      classKeys: g.classKeys,
      classText: groupClassText(db, g),
      noFormalExams: g.noFormalExams,
      schemeId: m?.id ?? null,
      schemeName: m?.name ?? null,
      coSchemeId: c?.id ?? null,
      coSchemeName: c?.name ?? null,
      exams: examsOf(db, school.id, y.id).filter((e) => e.groupId === g.id).length,
      locked: db.exams.some((e) => e.schoolId === school.id && e.groupId === g.id && !!e.stage),
      readiness: groupReadiness(db, school, g, y),
    };
  });
  const block = principalBlock(x, EXAM_TEXTS.principalOnlySettings);
  return { year: yearDto(y), years: yearChoices(db, school.id), groups, classes: classDtos(db, school.id, y.id, x.acc), limits: { nameMax: EXAM_GROUP_NAME_MAX, groupsMax: EXAM_GROUPS_MAX }, can: { edit: !block }, readOnlyReason: block };
}

const classWord = (k: ClassKey): string => CLASS_LABELS[k];

export function saveGroups(x: ExamX, input: ExamGroupsInputDto): ExamGroupsSaveResultDto {
  needNoLock(x);
  needSetupRead(x);
  needPrincipal(x, EXAM_TEXTS.principalOnlySettings);
  const { db, school } = x;
  const raw = Array.isArray(input.groups) ? input.groups : null;
  if (!raw || raw.length < 1) throw invalid('groups', 'Add at least one exam group.');
  if (raw.length > EXAM_GROUPS_MAX) throw invalid('groups', `A school has at most ${EXAM_GROUPS_MAX} exam groups.`);
  const current = groupsOf(db, school.id);
  const schoolBoards = new Set<Board>(school.ranges.map((r) => r.board));
  const names = new Set<string>();
  const next: ExamGroupRecord[] = raw.map((rg, i) => {
    const g = (isRecord(rg) ? rg : {}) as Record<string, unknown>;
    const f = (n: string): string => `groups.${i}.${n}`;
    const name = typeof g.name === 'string' ? g.name.trim() : '';
    if (name.length < 1 || name.length > EXAM_GROUP_NAME_MAX) throw invalid(f('name'), `Enter a name of 1 to ${EXAM_GROUP_NAME_MAX} characters.`);
    if (names.has(name.toLowerCase())) throw invalid(f('name'), `${name} is used twice.`, 'GROUP_NAME_EXISTS');
    names.add(name.toLowerCase());
    if (!BOARDS.includes(g.board as Board) || !schoolBoards.has(g.board as Board)) throw invalid(f('board'), 'Choose a board of this school.');
    const board = g.board as Board;
    const has = new Set(classesOf(school.ranges.filter((r) => r.board === board)));
    const keys = Array.isArray(g.classKeys) ? [...new Set(g.classKeys.filter((k): k is ClassKey => CLASS_KEYS.includes(k as ClassKey)))] : [];
    if (keys.length === 0) throw invalid(f('classKeys'), 'Choose at least one class.');
    const bad = keys.find((k) => !has.has(k));
    if (bad) throw invalid(f('classKeys'), `${classWord(bad)} is not a ${board} class of this school.`);
    const sorted = [...keys].sort((a, b) => classIndex(a) - classIndex(b));
    for (let n = 1; n < sorted.length; n++) {
      const prev = sorted[n - 1] as ClassKey;
      const cur = sorted[n] as ClassKey;
      // consecutive among the classes the school has for this board
      const between = CLASS_KEYS.slice(classIndex(prev) + 1, classIndex(cur)).some((k) => has.has(k));
      if (between) throw invalid(f('classKeys'), 'A group holds classes next to each other.', 'GROUP_NOT_CONSECUTIVE');
    }
    if (typeof g.noFormalExams !== 'boolean') throw invalid(f('noFormalExams'), 'Choose yes or no.');
    const existing = typeof g.id === 'string' ? current.find((c) => c.id === g.id) : undefined;
    if (typeof g.id === 'string' && !existing) throw invalid(f('id'), 'This exam group was not found.');
    return { id: existing?.id ?? id('exg'), schoolId: school.id, name, board, classKeys: sorted, noFormalExams: g.noFormalExams };
  });
  // every class of the school is in exactly one group per board
  const owner = new Map<string, number>();
  next.forEach((g, i) => {
    for (const k of g.classKeys) {
      const key = `${g.board}|${k}`;
      if (owner.has(key)) throw invalid(`groups.${i}.classKeys`, `${classWord(k)} is in two groups.`, 'CLASS_IN_TWO_GROUPS');
      owner.set(key, i);
    }
  });
  for (const board of schoolBoards) {
    for (const k of classesOf(school.ranges.filter((r) => r.board === board))) {
      if (!owner.has(`${board}|${k}`)) throw invalid('groups', `${classWord(k)} is in no group.`, 'CLASS_UNASSIGNED');
    }
  }
  // names that clash with nothing else, and the locks
  const nextIds = new Set(next.map((g) => g.id));
  for (const old of current) {
    const exams = db.exams.filter((e) => e.schoolId === school.id && e.groupId === old.id);
    const kept = next.find((g) => g.id === old.id);
    if (!kept) {
      if (exams.length) throw fail(409, 'GROUP_HAS_EXAMS', `${old.name} has exams. Move or delete them first.`);
      continue;
    }
    const sameClasses = kept.classKeys.join() === old.classKeys.join() && kept.board === old.board;
    if (!sameClasses && exams.some((e) => !!e.stage)) throw fail(409, 'SETUP_LOCKED', EXAM_TEXTS.setupLocked);
    if (!sameClasses) {
      const keep = new Set(kept.classKeys);
      const stray = exams.some((e) => e.classIds.some((cid) => { const c = db.classes.find((v) => v.id === cid); return !c || c.board !== kept.board || !keep.has(c.key); }));
      if (stray) throw fail(409, 'GROUP_HAS_EXAMS', `${old.name} has exams. Move or delete them first.`);
    }
    if (kept.noFormalExams && !old.noFormalExams && exams.length) throw fail(409, 'GROUP_HAS_EXAMS', `${old.name} has exams. Move or delete them first.`);
  }
  // removed groups lose their scales and formulas
  for (const old of current) {
    if (nextIds.has(old.id)) continue;
    for (const s of db.gradingSchemes) s.groupIds = s.groupIds.filter((g) => g !== old.id);
    db.termFormulas = db.termFormulas.filter((f) => f.groupId !== old.id);
  }
  for (const g of next) {
    if (!g.noFormalExams) continue;
    for (const s of db.gradingSchemes) s.groupIds = s.groupIds.filter((v) => v !== g.id);
  }
  const before = current.map((g) => `${g.name}:${g.board}:${g.classKeys.join('+')}${g.noFormalExams ? ':none' : ''}`).join('; ');
  db.examGroups = [...db.examGroups.filter((g) => g.schoolId !== school.id), ...next];
  const after = next.map((g) => `${g.name}:${g.board}:${g.classKeys.join('+')}${g.noFormalExams ? ':none' : ''}`).join('; ');
  audit(x, 'exam_groups_changed', `Before ${before}. After ${after}`);
  return { message: 'Exam groups saved.', groups: groupsOf(db, school.id).map((g) => ({ id: g.id, name: g.name })) };
}

