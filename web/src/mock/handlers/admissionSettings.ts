import type { AdmissionSettingsDto, SettingsClassDto, SettingsValues, SettingsYearDto } from '@/api/dto/enquiries';
import { ADMISSION_DOC_LABELS, ADMISSION_DOC_TYPES } from '@/domain/admissions';
import { CLASS_LABELS } from '@/domain/school';
import { admissionSettingsSchema, YEAR_REQUIRED } from '@/lib/validationEnquiries';
import { admissionAccess, admissionReason, entryClassKeys, requireAdmission, settingsOf } from '../admissionService';
import type { AdmissionSettingsRecord, SchoolRecord } from '../db';
import { badRequest, forbidden } from '../http';
import { route } from '../server';
import { logEvent } from '../services';
import { validate } from './auth';
import { caller, fieldError, findSchool, type Caller } from './schools';
import { NO_ADMISSION_VIEW } from './enquiries';

/**
 * Flow 10 (C): admission settings (screen 16). One row per school.
 * Contract: docs/flows/10-enquiry-registration-admission/0-requirements.md section 14C. Shared helpers: ../admissionService.ts.
 */

const LOCKED = 'The year cannot change because applications already exist. Withdraw or reject them first.';

function valuesOf(st: AdmissionSettingsRecord): SettingsValues {
  return {
    yearId: st.yearId,
    open: st.open,
    cutoffDate: st.cutoffDate,
    minAge: { ...st.minAge },
    registrationFee: st.registrationFee,
    offerDays: st.offerDays,
    interactionFromClass: st.interactionFromClass,
    rteClass: st.rteClass,
    rtePercent: st.rtePercent,
    managementLimit: { ...st.managementLimit },
    docRules: st.docRules.map((r) => ({ ...r, classKeys: r.classKeys === 'all' ? ('all' as const) : [...r.classKeys] })),
    extras: [...st.extras],
    visitSlotLimit: st.visitSlotLimit,
    escalationDays: st.escalationDays,
  };
}

/** Years that can be admitted for: Current and Upcoming. */
function yearChoices(c: Caller, s: SchoolRecord): SettingsYearDto[] {
  return c.db.academicYears
    .filter((y) => y.schoolId === s.id && y.status !== 'closed')
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((y) => ({ id: y.id, name: y.name, status: y.status, classCount: c.db.classes.filter((k) => k.yearId === y.id).length }));
}

function classRows(c: Caller, s: SchoolRecord, yearId: string | null): SettingsClassDto[] {
  const classIds = (key: string) => c.db.classes.filter((k) => k.yearId === yearId && k.key === key).map((k) => k.id);
  return entryClassKeys(s).map((key) => ({
    key,
    label: CLASS_LABELS[key],
    capacity: yearId ? c.db.divisions.filter((d) => classIds(key).includes(d.classId)).reduce((n, d) => n + d.capacity, 0) : 0,
  }));
}

function toDto(c: Caller, s: SchoolRecord, saved: boolean): AdmissionSettingsDto {
  const st = settingsOf(c.db, s);
  const a = admissionAccess(c, s);
  const applicationsExist = c.db.applications.some((p) => p.schoolId === s.id);
  const reason = admissionReason(c, s, a.settings);
  return {
    schoolId: s.id,
    schoolName: s.name,
    values: valuesOf(st),
    years: yearChoices(c, s),
    classes: classRows(c, s, st.yearId),
    applicationsExist,
    yearLockedReason: applicationsExist ? LOCKED : null,
    saved,
    updatedBy: st.updatedBy ?? null,
    updatedAt: st.updatedAt ?? null,
    docTypes: ADMISSION_DOC_TYPES.map((type) => ({ type, label: ADMISSION_DOC_LABELS[type] })),
    can: { edit: reason === null },
    readOnlyReason: reason,
  };
}

route('GET', '/schools/:id/admissions/settings', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = admissionAccess(c, s);
  if (!a.view) throw forbidden('NOT_ALLOWED', NO_ADMISSION_VIEW);
  const existed = c.db.admissionSettings.some((x) => x.schoolId === s.id);
  return toDto(c, s, existed);
});

route('PUT', '/schools/:id/admissions/settings', (ctx) => {
  const c = caller(ctx);
  const s = findSchool(c, ctx.params.id);
  const a = admissionAccess(c, s);
  requireAdmission(c, s, a.settings);
  const st = settingsOf(c.db, s);
  const body = validate(admissionSettingsSchema, ctx.body);
  const year = c.db.academicYears.find((y) => y.id === body.yearId && y.schoolId === s.id);
  if (!year || year.status === 'closed') throw fieldError('yearId', YEAR_REQUIRED);
  const applicationsExist = c.db.applications.some((p) => p.schoolId === s.id);
  if (applicationsExist && st.yearId && body.yearId !== st.yearId) throw fieldError('yearId', LOCKED, 'YEAR_LOCKED');

  const classKeys = new Set<string>(entryClassKeys(s));
  const unknown = (keys: string[]): boolean => keys.some((k) => !classKeys.has(k));
  if (unknown(Object.keys(body.minAge))) throw badRequest('CLASS_UNKNOWN', 'One of the classes is not taught at this school.');
  if (unknown(Object.keys(body.managementLimit))) throw badRequest('CLASS_UNKNOWN', 'One of the classes is not taught at this school.');
  if (body.rteClass && !classKeys.has(body.rteClass)) throw fieldError('rteClass', 'Choose a class this school teaches');
  if (body.interactionFromClass && !classKeys.has(body.interactionFromClass)) throw fieldError('interactionFromClass', 'Choose a class this school teaches');
  for (const r of body.docRules) if (r.classKeys !== 'all' && unknown(r.classKeys)) throw badRequest('CLASS_UNKNOWN', 'One of the classes is not taught at this school.');
  const types = body.docRules.map((r) => r.type);
  if (new Set(types).size !== types.length) throw badRequest('DOC_DUPLICATE', 'A document is listed twice.');
  if (body.open && !c.db.classes.some((k) => k.yearId === year.id)) throw fieldError('open', `No classes in ${year.name} yet. Add classes before you open admissions.`, 'NO_CLASSES');

  st.yearId = year.id;
  st.open = body.open;
  st.cutoffDate = body.cutoffDate;
  st.minAge = { ...body.minAge };
  st.registrationFee = body.registrationFee;
  st.offerDays = body.offerDays;
  st.interactionFromClass = body.interactionFromClass;
  st.rteClass = body.rteClass;
  st.rtePercent = body.rtePercent;
  st.managementLimit = { ...body.managementLimit };
  st.docRules = body.docRules.map((r) => ({ type: r.type, enabled: r.enabled, mandatory: r.mandatory, classKeys: r.classKeys === 'all' ? ('all' as const) : [...r.classKeys] }));
  st.extras = [...body.extras];
  st.visitSlotLimit = body.visitSlotLimit;
  st.escalationDays = body.escalationDays;
  st.updatedBy = c.person.name;
  st.updatedAt = ctx.now;
  logEvent('admission_settings_saved', `Admission settings of ${s.name} saved by ${c.person.name} (year ${year.name}, admissions ${st.open ? 'open' : 'closed'})`, c.person.id);
  return toDto(c, s, true);
});
