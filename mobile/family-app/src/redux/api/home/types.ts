import type { IconName, ToneName } from '@/utils/types';

export interface PersonStatus {
  label: string;
  tone: ToneName;
  icon?: IconName;
}

export interface HomePerson {
  id: string;
  name: string;
  initials: string;
  detail: string;
  status?: PersonStatus;
}

/** Which tab a Home card opens. */
export type HomeCardTarget = 'Fees' | 'Diary' | 'Messages';

export interface HomeCard {
  id: string;
  title: string;
  value: string;
  detail: string;
  tone: ToneName;
  icon: IconName;
  target?: HomeCardTarget;
}

export interface HomeEvent {
  id: string;
  title: string;
  /** Local date-time, "2026-12-06T10:00:00". */
  startsAt: string;
}

export interface HomeSummary {
  greetingName: string;
  initials: string;
  schoolName: string;
  /** Unread circulars and notes: the dot on the bell. */
  unreadCount: number;
  /** Heading above people, for example "Your children". */
  peopleTitle: string;
  people: HomePerson[];
  cards: HomeCard[];
  upcoming: HomeEvent[];
}
