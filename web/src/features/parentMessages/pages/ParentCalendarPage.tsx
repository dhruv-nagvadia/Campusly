import { CalendarOff, FileQuestion, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetParentSchoolCalendarQuery } from '@/api/endpoints/calendar';
import { useGetParentCircularsQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { PARENT_CALENDAR_PATH } from '../../communication/calendarUi';
import { isTypeFilter } from '../../communication/parentCalendarText';
import styles from '../calendar.module.css';
import { MessagesTabs } from '../parts/MessagesTabs';
import { ParentCalendarBody } from '../parts/ParentCalendarBody';

const NO_CHILD = 'No child is linked to this mobile number. Ask the school office.';
const NO_YEAR = 'The school has not started a school year yet.';
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Flow 14a-3, screen a17: the school's dates for the family's children: month grid and list, child chips, type filter, closed days, moved and cancelled
 * dates, and the closing dates of polls and consent forms. Read only. The address keeps the choices: `?month=yyyy-mm&child=<studentId>&type=<type>`.
 */
export function ParentCalendarPage() {
  useDocumentTitle('Calendar');
  const [params, setParams] = useSearchParams();
  const monthParam = params.get('month');
  const month = monthParam && MONTH.test(monthParam) ? monthParam : null;
  const childParam = params.get('child');
  const typeParam = params.get('type');
  const type = isTypeFilter(typeParam) ? typeParam : null;

  const { data, isLoading, isFetching, error, refetch } = useGetParentSchoolCalendarQuery({ ...(month ? { month } : {}), ...(childParam ? { childId: childParam } : {}) });
  const circulars = useGetParentCircularsQuery();

  const change = (changes: Record<string, string | null>, replace: boolean) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace });
  };

  // A child in the address that is not of this family: the server says "not found" and a retry would never help.
  const unknownChild = !!childParam && isApiError(error) && error.status === 404;
  const kids = data?.children ?? [];

  return (
    <div className={styles.page}>
      <PageHeader title="Calendar" subtitle="Holidays, exams, meetings and events for your children's classes." />
      <MessagesTabs unread={circulars.data?.unread ?? 0} current="calendar" />
      {unknownChild ? (
        <EmptyState
          icon={FileQuestion}
          title="We could not find that child."
          actions={
            <ButtonLink to={PARENT_CALENDAR_PATH} replace>
              Show all children
            </ButtonLink>
          }
        />
      ) : (
        <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
          {data &&
            (kids.length === 0 ? (
              <EmptyState icon={Users} title={data.emptyText ?? NO_CHILD} actions={<ButtonLink to="/home" variant="secondary">Back to Home</ButtonLink>} />
            ) : !data.yearName ? (
              <EmptyState icon={CalendarOff} title={NO_YEAR}>
                The calendar shows here once the school opens the year.
              </EmptyState>
            ) : (
              <div className={cn(styles.stack, isFetching && styles.busy)} aria-busy={isFetching} role={kids.length > 1 ? 'tabpanel' : undefined} aria-label={kids.length > 1 ? (kids.find((k) => k.studentId === data.childId)?.name ?? 'All children') : undefined}>
                <ParentCalendarBody
                  data={data}
                  type={type}
                  onMonth={(m) => change({ month: m }, false)}
                  onChild={(studentId) => change({ child: studentId }, true)}
                  onType={(t) => change({ type: t }, true)}
                />
              </div>
            ))}
        </QueryState>
      )}
    </div>
  );
}
