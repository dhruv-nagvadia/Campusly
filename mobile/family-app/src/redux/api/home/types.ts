import type { IconName, ToneName } from '@/utils/types';

/** Where a Home card or quick action leads. */
export type HomeTarget = 'Fees' | 'Diary' | 'Messages' | 'Attendance' | 'Results' | 'Calendar' | 'BusTracking';

export interface HomeChild {
  id: string;
  name: string;
  initials: string;
  detail: string;
  status: { label: string; tone: ToneName; icon: IconName };
}

export interface HomeFeesDue {
  amount: number;
  title: string;
  dueDate: string;
}

export interface HomeBus {
  etaMinutes: number;
  /** "On the way", "At school", "Trip not started". */
  statusLabel: string;
  stopName: string;
  live: boolean;
}

export interface HomePickup {
  id: string;
  personName: string;
  relation: string;
  time: string;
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
  /** Unread notifications: the dot on the bell. */
  unreadCount: number;
  child: HomeChild;
  feesDue: HomeFeesDue | null;
  bus: HomeBus;
  pickup: HomePickup | null;
  cards: HomeCard[];
  upcoming: HomeEvent[];
}
