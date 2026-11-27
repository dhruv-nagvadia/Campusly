import type { IconName, ToneName } from '@/utils/types';

/** Tabs a Home card or alert can open. */
export type HomeTarget = 'Attendance' | 'Approvals' | 'CollectFees' | 'Homework' | 'ParentChat' | 'Collection' | 'MyAttendance';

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
}
