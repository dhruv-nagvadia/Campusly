import type { CopyItemDto, CopyResultDto } from '@/api/dto/setup';
import { CLASS_LABELS } from '@/domain/school';
import { COPY_ITEM_LABELS, COPY_ITEM_KEYS, type CopyItemKey } from '@/domain/setup';
import { id } from '@/lib/ids';
import { profileClasses, syncSchoolYear } from './academicService';
import type { AcademicYearRecord, BellScheduleRecord, ClassSubjectRecord, DepartmentRecord, DesignationRecord, MockDb, SchoolRecord } from './db';

/**
 * Flow 8, screen 3: copy chosen setup items from one school of the Trust to another.
 * Never copied (brief section 5): staff, heads, Principal, teacher allocation, timetables.
 * A target item that already has data is skipped and listed with the reason.
 */

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The year a school's setup lives in: the Current year, else the latest one with classes, else the latest. */
export function setupYearOf(db: MockDb, schoolId: string): AcademicYearRecord | undefined {
  const years = db.academicYears.filter((y) => y.schoolId === schoolId).sort((a, b) => b.start.localeCompare(a.start));
  return years.find((y) => y.status === 'current') ?? years.find((y) => db.classes.some((c) => c.yearId === y.id)) ?? years[0];
}

const customDepartments = (db: MockDb, schoolId: string): DepartmentRecord[] => db.departments.filter((d) => d.schoolId === schoolId && !d.templateKey);

/** What the source has for each item, and whether the target already has it. */
export function copyItems(db: MockDb, source: SchoolRecord, target: SchoolRecord): CopyItemDto[] {
  const sy = setupYearOf(db, source.id);
  const ty = setupYearOf(db, target.id);
  const classes = sy ? db.classes.filter((c) => c.yearId === sy.id) : [];
  const divisions = sy ? db.divisions.filter((d) => d.yearId === sy.id) : [];
  const rows = sy ? db.classSubjects.filter((r) => r.yearId === sy.id) : [];
  const bells = sy ? db.bellSchedules.filter((b) => b.yearId === sy.id) : [];
  const holidays = sy ? db.holidays.filter((h) => h.yearId === sy.id).length : 0;
  const departments = customDepartments(db, source.id);
  const hasRules = db.timetableRules.some((r) => r.schoolId === source.id);

  const item = (key: CopyItemKey, count: number, countText: string, empty: string, targetHasData: boolean): CopyItemDto => ({
    key,
    label: COPY_ITEM_LABELS[key],
    count,
    countText: count > 0 ? countText : 'Nothing to copy',
    disabledReason: count > 0 ? null : empty,
    targetHasData,
  });

  return [
    item('departments', departments.length, plural(departments.length, 'department', 'departments'), `${source.name} has no departments of its own. Every school starts with the standard ones.`, customDepartments(db, target.id).length > 0),
    item('year', sy ? 1 : 0, sy ? `${sy.name}, ${plural(sy.terms.length, 'term', 'terms')}, ${plural(holidays, 'holiday', 'holidays')}` : '', `${source.name} has no academic year.`, db.academicYears.some((y) => y.schoolId === target.id)),
    item('classes', classes.length, `${plural(classes.length, 'class', 'classes')}, ${plural(divisions.length, 'division', 'divisions')}`, `${source.name} has no classes.`, !!ty && db.classes.some((c) => c.yearId === ty.id)),
    item('subjects', rows.length, `${plural(rows.length, 'subject with periods', 'subjects with periods')} in ${plural(new Set(rows.map((r) => r.classId)).size, 'class', 'classes')}`, `${source.name} has no periods per week set.`, !!ty && db.classSubjects.some((r) => r.yearId === ty.id)),
    item('bells', bells.length, plural(bells.length, 'schedule', 'schedules'), `${source.name} has no bell schedules.`, !!ty && db.bellSchedules.some((b) => b.yearId === ty.id)),
    item('rules', hasRules ? 1 : 0, 'Rules and limits the school set', `${source.name} uses the standard rules.`, db.timetableRules.some((r) => r.schoolId === target.id)),
  ];
}

interface Run {
  db: MockDb;
  source: SchoolRecord;
  target: SchoolRecord;
  by: string;
  now: number;
  today: string;
  result: CopyResultDto;
}

const copied = (r: Run, key: CopyItemKey, text: string): void => {
  r.result.copied.push({ key, label: COPY_ITEM_LABELS[key], text });
};
const skipped = (r: Run, key: CopyItemKey | 'detail', label: string, reason: string): void => {
  r.result.skipped.push({ key, label, reason });
};
const alreadyHas = (r: Run, key: CopyItemKey): void => skipped(r, key, COPY_ITEM_LABELS[key], 'Not copied: already has data');

function copyDepartments(r: Run): void {
  const { db, source, target } = r;
  const from = customDepartments(db, source.id);
  if (customDepartments(db, target.id).length > 0) return alreadyHas(r, 'departments');
  const map = new Map<string, string>();
  for (const d of from) {
    const copy: DepartmentRecord = { id: id('dep'), orgId: target.orgId, schoolId: target.id, name: d.name, on: d.on, headStaffId: null };
    map.set(d.id, copy.id);
    db.departments.push(copy);
  }
  let designations = 0;
  for (const g of db.designations.filter((x) => x.schoolId === source.id && !x.templateKey && map.has(x.departmentId))) {
    const copy: DesignationRecord = { ...g, id: id('dsg'), schoolId: target.id, departmentId: map.get(g.departmentId) ?? g.departmentId, reportsToId: null };
    db.designations.push(copy);
    designations++;
  }
  copied(r, 'departments', `${plural(from.length, 'department', 'departments')}${designations > 0 ? `, ${plural(designations, 'designation', 'designations')}` : ''}. Heads are not copied.`);
}

function copyYear(r: Run): void {
  const { db, source, target } = r;
  const from = setupYearOf(db, source.id);
  if (!from) return;
  if (db.academicYears.some((y) => y.schoolId === target.id)) return alreadyHas(r, 'year');
  const current = from.start <= r.today && r.today <= from.end;
  const year: AcademicYearRecord = {
    id: id('yr'),
    orgId: target.orgId,
    schoolId: target.id,
    name: from.name,
    start: from.start,
    end: from.end,
    status: current ? 'current' : 'upcoming',
    terms: from.terms.map((t) => ({ id: id('trm'), name: t.name, start: t.start, end: t.end })),
    workingDays: [...from.workingDays],
    saturdayRule: from.saturdayRule,
    createdBy: r.by,
    createdAt: r.now,
    ...(current ? { madeCurrentAt: r.now } : {}),
  };
  db.academicYears.push(year);
  const holidays = db.holidays.filter((h) => h.yearId === from.id);
  for (const h of holidays) db.holidays.push({ ...h, id: id('hol'), yearId: year.id });
  const events = db.schoolEvents.filter((e) => e.yearId === from.id);
  for (const e of events) db.schoolEvents.push({ ...e, id: id('evt'), yearId: year.id });
  syncSchoolYear(db, target);
  copied(r, 'year', `${year.name} (${current ? 'Current' : 'Upcoming'}), ${plural(holidays.length, 'holiday', 'holidays')}${events.length > 0 ? `, ${plural(events.length, 'event', 'events')}` : ''}.`);
}

function copyClasses(r: Run): void {
  const { db, source, target } = r;
  const from = setupYearOf(db, source.id);
  const to = setupYearOf(db, target.id);
  if (!from) return;
  if (!to) return skipped(r, 'classes', COPY_ITEM_LABELS.classes, 'Not copied: add an academic year first, or tick Academic year as well');
  if (db.classes.some((c) => c.yearId === to.id)) return alreadyHas(r, 'classes');
  const allowed = new Set(profileClasses(target.ranges).map((e) => `${e.key}|${e.board}`));
  const outside: string[] = [];
  let classes = 0;
  let divisions = 0;
  for (const c of db.classes.filter((x) => x.yearId === from.id)) {
    if (!allowed.has(`${c.key}|${c.board}`)) {
      outside.push(CLASS_LABELS[c.key]);
      continue;
    }
    const copy = { ...c, id: id('cls'), schoolId: target.id, yearId: to.id };
    db.classes.push(copy);
    classes++;
    for (const d of db.divisions.filter((x) => x.classId === c.id)) {
      db.divisions.push({ id: id('div'), schoolId: target.id, yearId: to.id, classId: copy.id, name: d.name, capacity: d.capacity, enrolled: 0, ...(d.stream ? { stream: d.stream } : {}) });
      divisions++;
    }
  }
  syncSchoolYear(db, target);
  if (classes > 0) copied(r, 'classes', `${plural(classes, 'class', 'classes')}, ${plural(divisions, 'division', 'divisions')}. Rooms, students and class teachers are not copied.`);
  if (outside.length > 0) skipped(r, 'detail', 'Classes outside the class range', `${[...new Set(outside)].join(', ')} ${outside.length === 1 ? 'is' : 'are'} outside this school's class range`);
}

function copySubjects(r: Run): void {
  const { db, source, target } = r;
  const from = setupYearOf(db, source.id);
  const to = setupYearOf(db, target.id);
  if (!from) return;
  if (!to || !db.classes.some((c) => c.yearId === to.id)) return skipped(r, 'subjects', COPY_ITEM_LABELS.subjects, 'Not copied: the school has no classes yet. Copy or add the classes first');
  if (db.classSubjects.some((x) => x.yearId === to.id)) return alreadyHas(r, 'subjects');
  const codeOf = (subjectId: string) => db.subjects.find((s) => s.id === subjectId)?.code;
  const mine = (code: string | undefined) => db.subjects.find((s) => s.schoolId === target.id && s.code === code && s.active);
  const missing = new Set<string>();
  let rows = 0;
  const classMap = new Map<string, string>();
  for (const c of db.classes.filter((x) => x.yearId === from.id)) {
    const hit = db.classes.find((x) => x.yearId === to.id && x.key === c.key && x.board === c.board);
    if (hit) classMap.set(c.id, hit.id);
  }
  for (const row of db.classSubjects.filter((x) => x.yearId === from.id)) {
    const classId = classMap.get(row.classId);
    if (!classId) continue;
    const subject = mine(codeOf(row.subjectId));
    if (!subject) {
      missing.add(codeOf(row.subjectId) ?? row.subjectId);
      continue;
    }
    const copy: ClassSubjectRecord = { ...row, id: id('cs'), yearId: to.id, classId, subjectId: subject.id };
    db.classSubjects.push(copy);
    rows++;
  }
  let groups = 0;
  for (const g of db.electiveGroups.filter((x) => x.yearId === from.id)) {
    const classId = classMap.get(g.classId);
    const ids = g.subjectIds.map((sid) => mine(codeOf(sid))?.id).filter((x): x is string => !!x);
    if (classId && ids.length >= 2) {
      db.electiveGroups.push({ ...g, id: id('elg'), yearId: to.id, classId, subjectIds: ids });
      groups++;
    }
  }
  if (rows > 0) copied(r, 'subjects', `${plural(rows, 'subject with periods', 'subjects with periods')}${groups > 0 ? `, ${plural(groups, 'elective group', 'elective groups')}` : ''}.`);
  if (missing.size > 0) skipped(r, 'detail', 'Subjects this school does not have', `${[...missing].sort().join(', ')} ${missing.size === 1 ? 'is' : 'are'} not in this school's subject list`);
}

function copyBells(r: Run): void {
  const { db, source, target } = r;
  const from = setupYearOf(db, source.id);
  const to = setupYearOf(db, target.id);
  if (!from) return;
  if (!to) return skipped(r, 'bells', COPY_ITEM_LABELS.bells, 'Not copied: add an academic year first, or tick Academic year as well');
  if (db.bellSchedules.some((b) => b.yearId === to.id)) return alreadyHas(r, 'bells');
  let reset = 0;
  const list = db.bellSchedules.filter((b) => b.yearId === from.id);
  for (const b of list) {
    const inside = (d: string) => d >= to.start && d <= to.end;
    const copy: BellScheduleRecord = { ...b, id: id('bel'), schoolId: target.id, yearId: to.id, validFrom: inside(b.validFrom) ? b.validFrom : to.start, slots: b.slots.map((s) => ({ ...s })), days: [...b.days], createdBy: r.by };
    if (b.validUntil && inside(b.validUntil)) copy.validUntil = b.validUntil;
    else delete copy.validUntil;
    if (copy.validFrom !== b.validFrom || (b.validUntil && !copy.validUntil)) reset++;
    db.bellSchedules.push(copy);
  }
  copied(r, 'bells', `${plural(list.length, 'schedule', 'schedules')}.${reset > 0 ? ` ${plural(reset, 'schedule has', 'schedules have')} season dates outside this year; review them.` : ''}`);
}

function copyRules(r: Run): void {
  const { db, source, target } = r;
  const from = db.timetableRules.find((x) => x.schoolId === source.id);
  if (!from) return;
  if (db.timetableRules.some((x) => x.schoolId === target.id)) return alreadyHas(r, 'rules');
  const nameOf = (designationId: string) => db.designations.find((d) => d.id === designationId)?.name;
  const limits: Record<string, number> = {};
  for (const [designationId, limit] of Object.entries(from.designationLimits)) {
    const mine = db.designations.find((d) => (d.schoolId === target.id || d.schoolId === null) && d.name === nameOf(designationId));
    if (mine) limits[mine.id] = limit;
  }
  db.timetableRules.push({ schoolId: target.id, rules: { ...from.rules, alternate: { ...from.rules.alternate } }, designationLimits: limits });
  copied(r, 'rules', `Rules and ${plural(Object.keys(limits).length, 'weekly limit', 'weekly limits')}.`);
}

/** Copies the chosen items in the order the checklist needs them. Returns what was copied and what was skipped. */
export function runCopy(db: MockDb, source: SchoolRecord, target: SchoolRecord, items: readonly CopyItemKey[], by: string, now: number, today: string): CopyResultDto {
  const run: Run = { db, source, target, by, now, today, result: { sourceName: source.name, copied: [], skipped: [] } };
  const chosen = new Set(items);
  const steps: Record<CopyItemKey, (r: Run) => void> = { departments: copyDepartments, year: copyYear, classes: copyClasses, subjects: copySubjects, bells: copyBells, rules: copyRules };
  for (const key of COPY_ITEM_KEYS) if (chosen.has(key)) steps[key](run);
  return run.result;
}
