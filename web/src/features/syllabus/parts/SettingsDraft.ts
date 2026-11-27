import type { LessonPlanScope, PlanFrequency, SectionKey, SyllabusSettingsDto } from '@/api/dto/syllabus';

export const SETTINGS_SUBTITLE = 'Set who sends lesson plans, when reminders and alerts go, and the date "Spread evenly" ends on.';

export const SECTION_KEYS: readonly SectionKey[] = ['pre_primary', 'primary', 'middle_secondary', 'senior_secondary'];
export const SECTION_LABELS: Record<SectionKey, string> = {
  pre_primary: 'Pre-primary',
  primary: 'Primary 1-5',
  middle_secondary: 'Middle and Secondary 6-10',
  senior_secondary: 'Senior Secondary 11-12',
};
export const SCOPE_LABELS: Record<LessonPlanScope, string> = { all: 'All teachers who have a subject', sections: 'Selected sections', none: 'None' };
export const FREQUENCY_LABELS: Record<PlanFrequency, string> = { weekly: 'Every week', chapter: 'For every chapter' };
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** The numbers the settings page accepts: the same limits the server checks (brief 14c, section 3.1). */
export const SETTING_LIMITS = {
  teacherLagLevel: { min: 1, max: 20 },
  principalLagLevel: { min: 2, max: 30 },
  alertRepeatDays: { min: 1, max: 30 },
  backDateDays: { min: 0, max: 30 },
} as const;
export type NumberKey = keyof typeof SETTING_LIMITS;
export const NUMBER_KEYS = Object.keys(SETTING_LIMITS) as NumberKey[];
export const TIME_KEYS = ['dueTime', 'firstReminderTime', 'secondReminderTime', 'dailyCheckTime'] as const;
export type TimeKey = (typeof TIME_KEYS)[number];

export const NUMBER_LABELS: Record<NumberKey, string> = {
  teacherLagLevel: 'Alert the teacher at (chapters behind)',
  principalLagLevel: 'Alert the Principal at (chapters behind)',
  alertRepeatDays: 'Alert again after (days)',
  backDateDays: 'Ticks may be dated back (days)',
};
export const TIME_LABELS: Record<TimeKey, string> = {
  dueTime: 'Due time',
  firstReminderTime: 'First reminder time',
  secondReminderTime: 'Second reminder time',
  dailyCheckTime: 'Daily check time',
};

/** Typed text for the boxes, so an empty box can be typed and checked on Save. */
export interface SettingsDraft {
  lessonPlansFor: LessonPlanScope;
  sections: SectionKey[];
  planFrequency: PlanFrequency;
  dueDay: string;
  firstReminderDay: string;
  dueTime: string;
  firstReminderTime: string;
  secondReminderTime: string;
  dailyCheckTime: string;
  teacherLagLevel: string;
  principalLagLevel: string;
  alertRepeatDays: string;
  backDateDays: string;
  plannedFinish: string;
}

/** Keeps the ticked sections in the order of `SECTION_KEYS` so two drafts of the same ticks compare equal. */
const inOrder = (ticked: readonly SectionKey[]): SectionKey[] => SECTION_KEYS.filter((s) => ticked.includes(s));

export const toDraft = (s: SyllabusSettingsDto): SettingsDraft => ({
  lessonPlansFor: s.lessonPlansFor,
  sections: inOrder(s.sections),
  planFrequency: s.planFrequency,
  dueDay: String(s.dueDay),
  firstReminderDay: String(s.firstReminderDay),
  dueTime: s.dueTime,
  firstReminderTime: s.firstReminderTime,
  secondReminderTime: s.secondReminderTime,
  dailyCheckTime: s.dailyCheckTime,
  teacherLagLevel: String(s.teacherLagLevel),
  principalLagLevel: String(s.principalLagLevel),
  alertRepeatDays: String(s.alertRepeatDays),
  backDateDays: String(s.backDateDays),
  plannedFinish: s.plannedFinish,
});

/** The settings the typed text means. Call it only after `settingsProblems` found nothing. */
export const settingsOf = (d: SettingsDraft): SyllabusSettingsDto => ({
  lessonPlansFor: d.lessonPlansFor,
  sections: [...d.sections],
  planFrequency: d.planFrequency,
  dueDay: Number(d.dueDay),
  dueTime: d.dueTime.trim(),
  firstReminderDay: Number(d.firstReminderDay),
  firstReminderTime: d.firstReminderTime.trim(),
  secondReminderTime: d.secondReminderTime.trim(),
  teacherLagLevel: Number(d.teacherLagLevel.trim()),
  principalLagLevel: Number(d.principalLagLevel.trim()),
  alertRepeatDays: Number(d.alertRepeatDays.trim()),
  dailyCheckTime: d.dailyCheckTime.trim(),
  plannedFinish: d.plannedFinish,
  backDateDays: Number(d.backDateDays.trim()),
});

export const timeOk = (v: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());
const whole = (t: string): number => (/^\d+$/.test(t.trim()) ? Number(t.trim()) : Number.NaN);
const dateOk = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime());

/** Field messages keyed by the DTO field name, so a server message for the same name lands on the same box. */
export function settingsProblems(d: SettingsDraft, yearStart: string, yearEnd: string, yearText: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of TIME_KEYS) if (!timeOk(d[k])) out[k] = 'Enter the time as HH:MM, for example 18:00.';
  for (const k of NUMBER_KEYS) {
    const { min, max } = SETTING_LIMITS[k];
    const n = whole(d[k]);
    if (!Number.isInteger(n) || n < min || n > max) out[k] = `Enter a whole number from ${min} to ${max}.`;
  }
  if (!out.teacherLagLevel && !out.principalLagLevel && Number(d.principalLagLevel) <= Number(d.teacherLagLevel)) out.principalLagLevel = 'Enter a number larger than the teacher level.';
  if (d.lessonPlansFor === 'sections' && d.sections.length === 0) out.sections = 'Choose at least one section.';
  if (!dateOk(d.plannedFinish) || d.plannedFinish < yearStart || d.plannedFinish > yearEnd) out.plannedFinish = `Choose a date between ${yearText}.`;
  return out;
}
