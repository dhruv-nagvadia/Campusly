import type { EventCategory } from '@/redux/api/calendar/types';
import type { IconName, ToneName } from '@/utils/types';

export type CalendarFilter = 'all' | EventCategory;

export interface EventRow {
  id: string;
  title: string;
  startsAt: string;
  when: string;
  location: string;
  note: string;
  categoryLabel: string;
  tone: ToneName;
  icon: IconName;
}

export interface MonthGroup {
  key: string;
  label: string;
  events: EventRow[];
}
