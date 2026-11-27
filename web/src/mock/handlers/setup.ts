import type { CheckItemDto, CopyOptionsDto, CopyResultDto, SchoolSetupCardDto, SetupDto, SetupState, SetupStepDto, StructureCheckDto, TrustSetupDto } from '@/api/dto/setup';
import type { AllocationDto } from '@/api/dto/timetable';
import { udiseOk } from '@/domain/school';
import { SETUP_STEP_KEYS, SETUP_STEP_PATHS, SETUP_STEP_TITLES, SETUP_TOTAL, lockedText, setupPercent, unmetNeeds, type SetupStatus, type SetupStepKey } from '@/domain/setup';
import { CLASS_GROUP_LABELS, WEEKDAYS_MON_FRI, classGroupOf, daysText, type ClassGroup } from '@/domain/timetable';
import { id } from '@/lib/ids';
import { copySetupSchema } from '@/lib/validationSetup';
import { currentYearOf } from '../academicService';
import type { AcademicYearRecord, MockDb, SchoolRecord } from '../db';
import { forbidden, HttpError } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { copyItems, runCopy } from '../setupCopy';
import { asOfDate, divisionsOf, layoutFor, personName, teachersOf, uncoveredDays } from '../timetableService';
import { schoolLock } from './academicYears';
import { allocationDto, ttAccess } from './allocation';
import { validate } from './auth';
import { caller, currentPrincipal, findSchool, isPrincipalOf, provideReadiness, type Caller } from './schools';
import { timetableRows } from './timetable';

/**
 * Flow 8: the setup checklist of a school and of a Trust, the structure check and copy setup.
 * Nothing is stored for the steps: every status is worked out from the live records of flows 4 to 7 each time
 * (SRS BR-11-04). The only stored rows are the time a school first reached Structure ready and the copy log.
 * Contract: docs/flows/8-setup-checklist-readiness/0-requirements.md section 14.
 */

const HOUR = 3_600_000;

interface Calc {
  dto: SetupDto;
  year: AcademicYearRecord | undefined;
  alloc: AllocationDto | null;
}

interface StepCalc {
  done: boolean;
  attention?: boolean;
  fact: string;
  hasData: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const academicHead = (db: MockDb, s: SchoolRecord) => db.departments.find((d) => d.schoolId === s.id && d.templateKey === 'academic');

/** Works out the ten steps of a school. Records the first time all ten are Done. */
export function setupOf(c: Caller, s: SchoolRecord): Calc {
  const db = c.db;
  const year = currentYearOf(db, s.id);
  const a = ttAccess(c, s);
  const infos = year ? divisionsOf(db, year.id) : [];
  const alloc = year && infos.length > 0 ? allocationDto(c, s, year, a) : null;
  const calc = {} as Record<SetupStepKey, StepCalc>;

  // 1 Branch profile: UDISE code, board and class range
  const udise = udiseOk(s.udise);
  calc.profile = {
    done: udise && s.ranges.length > 0,
    attention: !udise,
    fact: !udise ? 'The UDISE code is missing' : s.ranges.length === 0 ? 'The class range is not set' : `UDISE ${s.udise}, ${[...new Set(s.ranges.map((r) => r.board))].join(' and ')}`,
    hasData: true,
  };

  // 2 Principal
  const principal = currentPrincipal(db, s.id, c.today);
  const principalName = principal ? (db.people.find((p) => p.id === principal.personId)?.name ?? '') : '';
  calc.principal = { done: !!principal, fact: principal ? `${principalName} is the Principal` : 'No Principal yet', hasData: !!principal };

  // 3 Departments: the Academic department has a head
  const academic = academicHead(db, s);
  const headStaff = academic?.headStaffId ? db.staff.find((x) => x.id === academic.headStaffId) : undefined;
  calc.departments = {
    done: !!headStaff,
    fact: headStaff ? `${personName(db, headStaff)} heads the Academic department` : 'The Academic department has no head',
    hasData: db.departments.some((d) => d.schoolId === s.id && !!d.headStaffId),
  };

  // 4 Staff: an Active teacher with subjects
  const active = db.staff.filter((x) => x.schoolId === s.id && x.status === 'active');
  const teachers = teachersOf(db, s.id);
  const marked = teachers.filter((t) => (t.subjectIds?.length ?? 0) > 0);
  calc.staff = {
    done: marked.length > 0,
    fact: `${plural(active.length, 'active staff member', 'active staff')}, ${plural(marked.length, 'teacher', 'teachers')} with subjects`,
    hasData: active.length > 0,
  };

  // 5 Academic year: a Current year
  const upcoming = db.academicYears.find((y) => y.schoolId === s.id && y.status === 'upcoming');
  calc.year = {
    done: !!year,
    fact: year ? `${year.name} is the Current year` : upcoming ? `${upcoming.name} is Upcoming. Make a year Current` : 'No academic year yet',
    hasData: db.academicYears.some((y) => y.schoolId === s.id),
  };

  // 6 Classes and divisions
  const classIds = new Set(infos.map((i) => i.cls.id));
  calc.classes = {
    done: infos.length > 0,
    fact: infos.length > 0 ? `${plural(infos.length, 'division', 'divisions')} in ${plural(classIds.size, 'class', 'classes')}` : year ? 'No classes yet' : 'No Current year to hold classes',
    hasData: infos.length > 0,
  };

  // 7 Subjects and periods: every class from Class 1 up has class subjects
  const upper = year ? db.classes.filter((x) => x.yearId === year.id && !infos.find((i) => i.cls.id === x.id)?.pre) : [];
  const withSubjects = upper.filter((x) => db.classSubjects.some((cs) => cs.classId === x.id && cs.periods > 0));
  calc.subjects = {
    done: upper.length > 0 && withSubjects.length === upper.length,
    fact: upper.length === 0 ? 'No class from Class 1 up yet' : `${withSubjects.length} of ${plural(upper.length, 'class', 'classes')} from Class 1 up have subjects`,
    hasData: !!year && db.classSubjects.some((cs) => cs.yearId === year.id),
  };

  // 8 Teacher allocation: every subject seat has a teacher
  const timed = infos.filter((i) => !i.pre);
  calc.allocation = {
    done: !!alloc && alloc.required > 0 && alloc.missing === 0,
    fact: !alloc || alloc.required === 0 ? 'No subject seats to fill yet' : alloc.missing === 0 ? `All ${plural(alloc.required, 'subject seat has', 'subject seats have')} a teacher` : `${plural(alloc.missing, 'subject seat', 'subject seats')} without a teacher`,
    hasData: !!year && (db.subjectAllocations.some((r) => r.yearId === year.id) || db.classTeachers.some((r) => r.yearId === year.id)),
  };

  // 9 Bell schedules: every class group has a weekday schedule
  const groups = [...new Set(timed.map((i) => classGroupOf(i.cls.key)).filter((g): g is ClassGroup => !!g))];
  const date = year ? asOfDate(year, c.today) : c.today;
  const gaps = year
    ? groups.flatMap((g) => {
        const days = uncoveredDays(layoutFor(db, year, g, date)).filter((d) => WEEKDAYS_MON_FRI.includes(d));
        return days.length > 0 ? [{ group: g, days }] : [];
      })
    : [];
  calc.bells = {
    done: groups.length > 0 && gaps.length === 0,
    fact: groups.length === 0 ? 'No class group needs a schedule yet' : gaps.length === 0 ? `${plural(groups.length, 'class group has', 'class groups have')} a weekday schedule` : `${CLASS_GROUP_LABELS[gaps[0]?.group ?? 'upper']} has none for ${daysText(gaps[0]?.days ?? [])}`,
    hasData: !!year && db.bellSchedules.some((b) => b.yearId === year.id),
  };

  // 10 Timetables: every division from Class 1 up is published with no unpublished changes
  const rows = year && timed.length > 0 ? timetableRows(c, s, year).filter((r) => !r.pre) : [];
  const published = rows.filter((r) => r.status === 'published');
  const changes = rows.filter((r) => r.status === 'changes').length;
  calc.timetables = {
    done: rows.length > 0 && published.length === rows.length,
    fact: rows.length === 0 ? 'No division from Class 1 up yet' : `${published.length} of ${plural(rows.length, 'division', 'divisions')} published${changes > 0 ? `, ${plural(changes, 'has', 'have')} changes not published` : ''}`,
    hasData: !!year && db.timetableVersions.some((v) => v.yearId === year.id),
  };

  // statuses: a step waits for the steps it needs
  const doneSet = new Set(SETUP_STEP_KEYS.filter((k) => calc[k].done));
  const statusOf = (k: SetupStepKey): SetupStatus => (doneSet.has(k) ? 'done' : unmetNeeds(k, doneSet).length > 0 ? 'locked' : 'pending');
  const next = SETUP_STEP_KEYS.find((k) => statusOf(k) === 'pending');
  const steps: SetupStepDto[] = SETUP_STEP_KEYS.map((k, i) => {
    const status = statusOf(k);
    const needs = unmetNeeds(k, doneSet);
    const attention = status === 'pending' && !!calc[k].attention;
    return {
      key: k,
      number: i + 1,
      title: SETUP_STEP_TITLES[k],
      status,
      attention,
      fact: calc[k].fact,
      to: `/schools/${s.id}${SETUP_STEP_PATHS[k]}`,
      action: status === 'done' ? 'View' : attention ? 'Fix' : k === next ? 'Continue' : 'Open',
      needs: needs.map((n) => ({ key: n, title: SETUP_STEP_TITLES[n], status: statusOf(n) })),
      lockedReason: status === 'locked' ? lockedText(needs) : null,
      hasData: calc[k].hasData,
    };
  });

  const done = steps.filter((x) => x.status === 'done').length;
  const record = db.structureReady.find((r) => r.schoolId === s.id);
  if (done === SETUP_TOTAL && !record && s.status !== 'archived') {
    const firstSchool = Math.min(...db.schools.filter((x) => x.orgId === s.orgId).map((x) => x.createdAt));
    db.structureReady.push({
      schoolId: s.id,
      readyAt: c.ctx.now,
      readyBy: c.person.name,
      hoursSinceSignup: c.org.createdAt ? Math.max(0, Math.round((c.ctx.now - c.org.createdAt) / HOUR)) : null,
      hoursSinceFirstSchool: Number.isFinite(firstSchool) ? Math.max(0, Math.round((c.ctx.now - firstSchool) / HOUR)) : null,
    });
    logEvent('structure_ready', `${s.name} reached Structure ready`, c.person.id);
  }
  const ready = db.structureReady.find((r) => r.schoolId === s.id);
  const state: SetupState = done === SETUP_TOTAL ? 'ready' : ready ? 'attention' : 'setting_up';
  const firstOpen = steps.find((x) => x.status !== 'done');
  const lock = schoolLock(c, s);
  const nextStep = next ? steps.find((x) => x.key === next) : undefined;

  const dto: SetupDto = {
    schoolId: s.id,
    schoolName: s.name,
    schoolStatus: s.status,
    year: year ? { id: year.id, name: year.name } : null,
    steps,
    done,
    total: SETUP_TOTAL,
    percent: setupPercent(done),
    state,
    readyAt: ready?.readyAt ?? null,
    attentionStep: state === 'attention' ? (firstOpen?.title ?? null) : null,
    next: nextStep ? { key: nextStep.key, title: nextStep.title, to: nextStep.to } : null,
    can: { check: (c.kind === 'trust' && c.caps.editSetup) || isPrincipalOf(c, s), copy: c.kind === 'trust' && c.caps.editSetup },
    readOnlyReason: lock?.message ?? null,
  };
  return { dto, year, alloc };
}

provideReadiness((c, s) => {
  const { dto } = setupOf(c, s);
  return { done: dto.done, total: dto.total };
});

/* ---------- the school checklist ---------- */

route('GET', '/schools/:id/setup', (ctx) => {
  const c = caller(ctx);
  return setupOf(c, findSchool(c, ctx.params.id)).dto;
});

/* ---------- structure check ---------- */

function warningsOf(c: Caller, s: SchoolRecord, year: AcademicYearRecord | undefined, alloc: AllocationDto | null): CheckItemDto[] {
  const db = c.db;
  const out: CheckItemDto[] = [];
  const noHead = db.departments.filter((d) => d.schoolId === s.id && d.on && !d.headStaffId);
  if (noHead.length > 0) out.push({ key: 'heads', title: 'Departments', text: `${plural(noHead.length, 'department has', 'departments have')} no head: ${noHead.slice(0, 3).map((d) => d.name).join(', ')}${noHead.length > 3 ? ` and ${noHead.length - 3} more` : ''}`, to: `/schools/${s.id}/departments` });
  const invites = db.invites.filter((i) => i.schoolId === s.id && i.status === 'pending').length;
  if (invites > 0) out.push({ key: 'invites', title: 'Staff invites', text: `${plural(invites, 'staff invite is', 'staff invites are')} not accepted yet`, to: `/schools/${s.id}/staff` });
  if (year && alloc) {
    const none = alloc.divisions.filter((d) => !d.classTeacher.staff);
    if (none.length > 0) out.push({ key: 'class_teachers', title: 'Class teachers', text: `${plural(none.length, 'division has', 'divisions have')} no class teacher: ${none.slice(0, 4).map((d) => d.label).join(', ')}${none.length > 4 ? ` and ${none.length - 4} more` : ''}`, to: `/schools/${s.id}/allocation` });
  }
  if (!s.affiliationNo.trim()) out.push({ key: 'affiliation', title: 'Affiliation number', text: 'The affiliation number is missing from the school profile', to: `/schools/${s.id}` });
  return out;
}

route('POST', '/schools/:id/setup/check', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const { dto, year, alloc } = setupOf(c, s);
  if (!dto.can.check) throw forbidden('NOT_ALLOWED', 'Only a Trustee with edit access or the Principal can run the structure check.');
  const blocking: CheckItemDto[] = dto.steps.filter((x) => x.status !== 'done').map((x) => ({ key: x.key, title: x.title, text: x.status === 'locked' ? `${x.fact}. ${x.lockedReason ?? ''}` : x.fact, to: x.to }));
  const warnings = warningsOf(c, s, year, alloc);
  const headline: StructureCheckDto['headline'] = dto.state === 'ready' ? (warnings.length > 0 ? 'ready_with_warnings' : 'ready') : dto.state === 'attention' ? 'attention' : 'not_ready';
  logEvent('setup_checked', `${s.name}: ${dto.done} of ${dto.total} steps done, ${warnings.length} warnings, by ${c.person.name}`, c.person.id);
  const result: StructureCheckDto = { headline, blocking, warnings, checkedAt: ctx.now, readyAt: dto.readyAt, attentionStep: dto.attentionStep };
  return result;
});

/* ---------- the Trust's setup ---------- */

route('GET', '/trust/setup', (ctx) => {
  const c = caller(ctx);
  if (c.kind !== 'trust') throw forbidden('NOT_ALLOWED', 'This page belongs to the Trust.');
  const db = c.db;
  const access = c.assignment.branchAccess ?? 'all';
  const schools = db.schools.filter((s) => s.orgId === c.org.id && s.status !== 'archived' && (access === 'all' || access.includes(s.id)));
  const cards: SchoolSetupCardDto[] = schools
    .map((s) => {
      const { dto } = setupOf(c, s);
      return {
        id: s.id,
        name: s.name,
        city: s.city,
        boards: [...new Set(s.ranges.map((r) => r.board))],
        status: s.status as SchoolSetupCardDto['status'],
        done: dto.done,
        total: dto.total,
        percent: dto.percent,
        state: dto.state,
        readyAt: dto.readyAt,
        attentionStep: dto.attentionStep,
        next: dto.next,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const ids = new Set(schools.map((s) => s.id));
  const trustAssignments = db.assignments.filter((a) => a.kind === 'trust' && a.orgId === c.org.id);
  const dto: TrustSetupDto = {
    trustName: c.org.name,
    counts: {
      schools: schools.length,
      live: schools.filter((s) => s.status === 'live').length,
      staff: db.staff.filter((x) => ids.has(x.schoolId) && x.status === 'active').length,
      divisions: schools.reduce((n, s) => n + (currentYearOf(db, s.id) ? db.divisions.filter((d) => d.yearId === currentYearOf(db, s.id)?.id).length : 0), 0),
      members: trustAssignments.length,
      pendingInvites: db.invites.filter((i) => i.orgId === c.org.id && i.status === 'pending' && !i.schoolId).length,
    },
    schools: cards,
    can: { newSchool: c.caps.editSetup },
    readOnlyReason: c.caps.readOnly ? 'You have view-only access.' : null,
  };
  return dto;
});

/* ---------- copy setup ---------- */

function requireCopy(c: Caller): void {
  if (c.kind !== 'trust' || !c.caps.editSetup) throw forbidden('NOT_ALLOWED', 'Only a Trustee with Owner or Full access can copy setup from another school.');
}

route('GET', '/schools/:id/setup/copy', (ctx) => {
  const c = caller(ctx);
  const target = findSchool(c, ctx.params.id);
  requireCopy(c);
  const sources = c.db.schools.filter((s) => s.orgId === c.org.id && s.id !== target.id && s.status !== 'archived');
  const dto: CopyOptionsDto = {
    schoolId: target.id,
    schoolName: target.name,
    sources: sources.map((s) => ({ id: s.id, name: s.name, city: s.city, items: copyItems(c.db, s, target) })).sort((a, b) => a.name.localeCompare(b.name)),
  };
  return dto;
});

route('POST', '/schools/:id/setup/copy', (ctx) => {
  const c = caller(ctx);
  const target = findSchool(c, ctx.params.id);
  requireCopy(c);
  const lock = schoolLock(c, target);
  if (lock) throw forbidden(lock.code, lock.message);
  const data = validate(copySetupSchema, ctx.body);
  const source = c.db.schools.find((s) => s.id === data.sourceSchoolId && s.orgId === c.org.id && s.status !== 'archived');
  if (!source || source.id === target.id) throw new HttpError(400, 'VALIDATION_ERROR', 'Choose another school of this Trust.', { fields: { sourceSchoolId: 'Choose another school of this Trust' } });
  const options = copyItems(c.db, source, target);
  const bad = data.items.find((k) => options.find((o) => o.key === k)?.disabledReason);
  if (bad) throw new HttpError(400, 'VALIDATION_ERROR', options.find((o) => o.key === bad)?.disabledReason ?? 'This item cannot be copied.', { fields: { items: options.find((o) => o.key === bad)?.disabledReason ?? '' } });
  const result: CopyResultDto = runCopy(c.db, source, target, data.items, c.person.name, ctx.now, c.today);
  c.db.setupCopies.push({
    id: id('cpy'),
    sourceSchoolId: source.id,
    targetSchoolId: target.id,
    copied: result.copied.map((x) => x.key),
    skipped: result.skipped.map((x) => x.key),
    copiedBy: c.person.name,
    copiedAt: ctx.now,
  });
  logEvent('setup_copied', `${source.name} to ${target.name}: ${result.copied.map((x) => x.key).join(', ') || 'nothing'} copied, ${result.skipped.length} skipped, by ${c.person.name}`, c.person.id);
  return result;
});

