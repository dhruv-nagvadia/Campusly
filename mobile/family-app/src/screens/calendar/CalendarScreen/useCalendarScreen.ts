import { useState } from 'react';
import { LayoutAnimation } from 'react-native';

import { useToast } from '@/hooks/useToast';
import { useGetEventsQuery } from '@/redux/api/calendar/calendarApi';
import type { EventCategory, SchoolEvent } from '@/redux/api/calendar/types';
import { categoryStyle } from '@/utils/categoryStyle';
import { formatDayTime, formatTime, formatWeekday } from '@/utils/formatDate';
import { getErrorMessage } from '@/utils/getErrorMessage';

import type { CalendarFilter, EventRow, MonthGroup } from './types';

const LABEL: Record<EventCategory, string> = { exam: 'Exam', holiday: 'Holiday', event: 'Event', meeting: 'Meeting', sports: 'Sports' };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const whenOf = (event: SchoolEvent): string => {
  if (event.allDay) {
    return event.endsAt ? `${formatWeekday(event.startsAt)} to ${formatWeekday(event.endsAt)}` : `${formatWeekday(event.startsAt)} · All day`;
  }
  return event.endsAt ? `${formatDayTime(event.startsAt)} to ${formatTime(event.endsAt)}` : formatDayTime(event.startsAt);
};

export const useCalendarScreen = () => {
  const toast = useToast();
  const [filter, setFilter] = useState<CalendarFilter>('all');
  const { data, isLoading, isFetching, isError, error, refetch } = useGetEventsQuery();
  const today = new Date().toISOString().slice(0, 10);

  const upcoming = (data ?? []).filter((event) => (event.endsAt ?? event.startsAt).slice(0, 10) >= today);
  const rows: EventRow[] = upcoming
    .filter((event) => filter === 'all' || event.category === filter || (filter === 'event' && (event.category === 'sports' || event.category === 'meeting')))
    .map((event) => ({
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      when: whenOf(event),
      location: event.location,
      note: event.note,
      categoryLabel: LABEL[event.category],
      ...categoryStyle(event.category),
    }));

  const groups = rows.reduce<MonthGroup[]>((list, row) => {
    const date = new Date(row.startsAt);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    const last = list[list.length - 1];
    if (last?.key === key) last.events.push(row);
    else list.push({ key, label: `${MONTHS[date.getMonth()]} ${date.getFullYear()}`, events: [row] });
    return list;
  }, []);

  const count = (category: EventCategory) => upcoming.filter((event) => event.category === category).length;

  return {
    filter,
    filters: [
      { key: 'all' as const, label: 'All' },
      { key: 'exam' as const, label: 'Exams', count: count('exam') },
      { key: 'holiday' as const, label: 'Holidays', count: count('holiday') },
      { key: 'event' as const, label: 'Events', count: count('event') + count('sports') + count('meeting') },
    ],
    groups,
    isLoading,
    refreshing: isFetching && !isLoading,
    errorMessage: isError ? getErrorMessage(error) : null,
    onRefresh: refetch,
    onChangeFilter: (next: CalendarFilter) => {
      LayoutAnimation.easeInEaseOut();
      setFilter(next);
    },
    onAddToCalendar: (title: string) => toast(`${title} added to your phone calendar`),
  };
};
