import type { MarksSettingsDto, MarksSettingsInputDto, MarksSettingsSaveResultDto, MarksSettingsStaffDto } from '@/api/dto/marks';
import { MARKS_SETTINGS_DEFAULTS, MARKS_TEXTS, marksSettingsPreview, marksSettingsProblems, type MarksSettingsValues } from '@/domain/marks';
import { forbidden } from './http';
import { err, marksSettingsOf, nameOfPerson, type MarksX } from './marksCore';
import { staffName } from './leaveService';
import { logEvent } from './services';

/**
 * Marks settings (Flow 15b-2, b13, MD17): grace, half marks, lock by class, the Check flag threshold and the reminder time. One row per school; the Principal
 * edits it, the exam cell reads it. A change is never applied to a mark already given: grace stores its own limit and pass mark at the time (3.7).
 */

const canRead = (x: MarksX): boolean => x.acc.cell;

/** Active staff the Principal may name for grace (teachers and leaders, not the Principal). */
function staffChoices(x: MarksX): MarksSettingsStaffDto[] {
  const { db } = x;
  return db.staff
    .filter((s) => s.schoolId === x.school.id && s.status === 'active')
    .map((s) => ({ id: s.id, name: staffName(db, s), roleText: db.designations.find((d) => d.id === s.designationId)?.name ?? 'Staff' }))
    .filter((s) => s.roleText !== 'Principal')
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function settingsDto(x: MarksX): MarksSettingsDto {
  if (!canRead(x)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  const values = marksSettingsOf(x.db, x.school.id);
  const row = x.db.marksSettings.find((r) => r.schoolId === x.school.id);
  const choices = staffChoices(x);
  const names = values.graceStaffIds.map((id) => choices.find((c) => c.id === id)?.name).filter((n): n is string => !!n);
  const principal = x.acc.kind === 'principal';
  const blocked = x.lock ? x.lock.message : null;
  return {
    values,
    defaults: MARKS_SETTINGS_DEFAULTS,
    preview: marksSettingsPreview(values, names),
    staffChoices: choices,
    updatedByName: row ? nameOfPerson(x.db, row.updatedBy) || row.updatedBy : null,
    updatedAt: row?.updatedAt ?? null,
    can: { edit: principal && !blocked, reason: !principal ? MARKS_TEXTS.settingsRead : blocked },
    readOnlyReason: !principal ? MARKS_TEXTS.settingsRead : blocked,
  };
}

export function saveSettings(x: MarksX, input: MarksSettingsInputDto): MarksSettingsSaveResultDto {
  if (!canRead(x)) throw forbidden('NOT_ALLOWED', MARKS_TEXTS.denied);
  if (x.acc.kind !== 'principal') throw forbidden('READ_ONLY', MARKS_TEXTS.settingsRead);
  if (x.lock) throw forbidden(x.lock.code, x.lock.message);
  const raw = (input?.values ?? {}) as Partial<MarksSettingsValues>;
  const known = new Set(staffChoices(x).map((s) => s.id));
  const allowed: (keyof MarksSettingsValues)[] = ['halfMarks', 'lockClassByClass', 'graceLimit', 'graceSubjectsMax', 'graceGivenBy', 'graceStaffIds', 'graceExamTypes', 'graceShownToParents', 'flagBelowPercent', 'reminderTime'];
  const patch: Partial<MarksSettingsValues> = {};
  for (const k of allowed) if (raw[k] !== undefined) (patch as Record<string, unknown>)[k] = raw[k];
  const problems = marksSettingsProblems(patch, known);
  if (Object.keys(problems).length > 0) throw err('VALIDATION_ERROR', { fields: problems });
  const before = marksSettingsOf(x.db, x.school.id);
  const next: MarksSettingsValues = { ...before, ...patch };
  // "principal only" keeps no named people (the list would be dead data)
  if (next.graceGivenBy === 'principal_only') next.graceStaffIds = [];
  const changed = (Object.keys(next) as (keyof MarksSettingsValues)[]).filter((k) => JSON.stringify(next[k]) !== JSON.stringify(before[k]));
  if (changed.length === 0) return { settings: settingsDto(x), changed: [], message: MARKS_TEXTS.settingsNothing };
  const row = x.db.marksSettings.find((r) => r.schoolId === x.school.id);
  if (row) {
    row.values = next;
    row.updatedBy = x.person.id;
    row.updatedAt = x.now;
  } else x.db.marksSettings.push({ schoolId: x.school.id, values: next, updatedBy: x.person.id, updatedAt: x.now });
  logEvent('marks_settings_saved', changed.join(', '), x.person.id);
  return { settings: settingsDto(x), changed: changed as string[], message: MARKS_TEXTS.settingsSaved };
}
