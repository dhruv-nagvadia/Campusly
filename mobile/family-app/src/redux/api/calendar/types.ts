export type EventCategory = 'exam' | 'holiday' | 'event' | 'meeting' | 'sports';

export interface SchoolEvent {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  category: EventCategory;
  location: string;
  note: string;
}
