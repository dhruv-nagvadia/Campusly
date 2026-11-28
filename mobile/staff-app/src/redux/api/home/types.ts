import type { IconName, ToneName } from '@/utils/types';

/** Tabs a Home card or alert can open. */
export type HomeTarget =
  | 'Attendance'
  | 'Approvals'
  | 'CollectFees'
  | 'Homework'
  | 'ParentChat'
  | 'Collection'
  | 'MyAttendance'
  | 'StudentAttendance'
  | 'Receipts'
  | 'Trip'
  | 'Leave'
  | 'AllNotices'
  | 'Timetable'
  | 'Leaves'
  | 'TripRoute';

export interface HomeAlert {
  title: string;
  detail: string;
  actionLabel: string;
  target: HomeTarget;
}

export interface PersonPill {
  label: string;
  tone: ToneName;
}

export interface HomePerson {
  id: string;
  name: string;
  /** Short text in the square badge, for example "5A". */
  badge: string;
  detail: string;
  pills: PersonPill[];
}

export interface HomeCard {
  id: string;
  title: string;
  value: string;
  detail: string;
  tone: ToneName;
  icon: IconName;
  target?: HomeTarget;
}

export interface TimetableSlot {
  id: string;
  startsAt: string;
  endsAt: string;
  subject: string;
  detail: string;
}

/** A round shortcut button on Home. */
export interface HomeAction {
  id: string;
  label: string;
  icon: IconName;
  tone: ToneName;
  target: HomeTarget;
  badge: number;
}

/** A goal with a progress bar, for example fee collection this term. */
export interface HomeProgress {
  id: string;
  title: string;
  value: string;
  detail: string;
  /** 0 to 1. */
  ratio: number;
  tone: ToneName;
}

export interface HomeListItem {
  id: string;
  icon: IconName;
  tone: ToneName;
  title: string;
  detail: string;
  trailing?: string;
  target?: HomeTarget;
}

/** A titled list on Home (needs attention, staff on leave, today's schedule). */
export interface HomeList {
  id: string;
  title: string;
  items: HomeListItem[];
}

export interface HomeSummary {
  greetingName: string;
  initials: string;
  /** "Demo School Bopal · Teacher" */
  subtitle: string;
  unreadCount: number;
  alert: HomeAlert | null;
  peopleTitle: string;
  people: HomePerson[];
  cards: HomeCard[];
  timetable: TimetableSlot[];
  actions: HomeAction[];
  progress: HomeProgress[];
  lists: HomeList[];
}
