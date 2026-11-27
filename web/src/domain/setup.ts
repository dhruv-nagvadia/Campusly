/**
 * Flow 8 rules: the ten steps of a school's setup checklist, what each one needs and where it opens.
 * Pure data and functions: the screens and the mock server use the same ones.
 * Brief: docs/flows/8-setup-checklist-readiness/0-requirements.md
 */

export const SETUP_STEP_KEYS = ['profile', 'principal', 'departments', 'staff', 'year', 'classes', 'subjects', 'allocation', 'bells', 'timetables'] as const;
export type SetupStepKey = (typeof SETUP_STEP_KEYS)[number];

export const SETUP_TOTAL = SETUP_STEP_KEYS.length;

export const SETUP_STEP_TITLES: Record<SetupStepKey, string> = {
  profile: 'Branch profile',
  principal: 'Assign Principal',
  departments: 'Departments and heads',
  staff: 'Add staff',
  year: 'Academic year and calendar',
  classes: 'Classes and divisions',
  subjects: 'Subjects and periods per week',
  allocation: 'Teacher allocation',
  bells: 'Bell schedules',
  timetables: 'Timetables',
};

/** A step is locked until every step it needs is Done (SRS BR-11-02, user answer 4: bell schedules also need the classes). */
export const SETUP_STEP_NEEDS: Record<SetupStepKey, readonly SetupStepKey[]> = {
  profile: [],
  principal: [],
  departments: [],
  staff: ['departments'],
  year: [],
  classes: ['year'],
  subjects: ['classes'],
  allocation: ['staff', 'subjects'],
  bells: ['year', 'classes'],
  timetables: ['allocation', 'bells'],
};

/** Where a step opens, under /schools/:schoolId. */
export const SETUP_STEP_PATHS: Record<SetupStepKey, string> = {
  profile: '',
  principal: '/leadership',
  departments: '/departments',
  staff: '/staff',
  year: '/years',
  classes: '/classes',
  subjects: '/subjects',
  allocation: '/allocation',
  bells: '/bell-schedules',
  timetables: '/timetable',
};

export type SetupStatus = 'done' | 'pending' | 'locked';

/** Percentage of steps Done, rounded. */
export const setupPercent = (done: number, total: number = SETUP_TOTAL): number => (total === 0 ? 0 : Math.round((done / total) * 100));

/** The steps this one still waits for, in checklist order. */
export function unmetNeeds(key: SetupStepKey, done: ReadonlySet<SetupStepKey>): SetupStepKey[] {
  return SETUP_STEP_NEEDS[key].filter((k) => !done.has(k));
}

/** The text on a locked row: "Needs Add staff and Subjects and periods per week first". */
export function lockedText(needs: readonly SetupStepKey[]): string {
  const names = needs.map((k) => SETUP_STEP_TITLES[k]);
  const list = names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `Needs ${list} first`;
}

/* ---------- copy setup ---------- */

export const COPY_ITEM_KEYS = ['departments', 'year', 'classes', 'subjects', 'bells', 'rules'] as const;
export type CopyItemKey = (typeof COPY_ITEM_KEYS)[number];

export const COPY_ITEM_LABELS: Record<CopyItemKey, string> = {
  departments: 'Departments and designations the school added',
  year: 'Academic year dates, terms and holidays',
  classes: 'Classes and divisions',
  subjects: 'Subjects and periods per week',
  bells: 'Bell schedules',
  rules: 'Timetable rules and weekly limits',
};

export const COPY_NEVER = 'Staff, heads, Principal, teacher allocation and timetables are never copied.';
