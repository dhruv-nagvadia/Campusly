import { RotateCw } from 'lucide-react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { SchoolCalendarDto } from '@/api/dto/calendar';
import { useGetCalendarEntryQuery } from '@/api/endpoints/calendar';
import { Alert, Button, Drawer, EmptyState, Skeleton } from '@/components/ui';
import { CalendarEntryBody } from './CalendarEntryBody';

interface Props {
  schoolId: string;
  /** An existing entry to open, or null to add one. */
  entryId: string | null;
  /** The month answer the drawer was opened from: classes, limits, year bounds and the can flags. */
  calendar: SchoolCalendarDto;
  onClose: () => void;
}

/** Flow 14a-3, screen a16: add, change, show or hide, cancel or delete a calendar entry; a role that may not change it reads it. */
export function CalendarEntryDrawer({ schoolId, entryId, calendar, onClose }: Props) {
  if (entryId === null) return <CalendarEntryBody schoolId={schoolId} calendar={calendar} detail={null} reread={() => Promise.resolve(null)} onClose={onClose} />;
  return <Existing schoolId={schoolId} entryId={entryId} calendar={calendar} onClose={onClose} />;
}

function Existing({ schoolId, entryId, calendar, onClose }: Props & { entryId: string }) {
  const { data, isLoading, error, refetch } = useGetCalendarEntryQuery({ schoolId, entryId });

  if (data) {
    const reread = async (): Promise<number | null> => {
      try {
        return (await refetch().unwrap()).item.version;
      } catch {
        return null;
      }
    };
    return <CalendarEntryBody schoolId={schoolId} calendar={calendar} detail={data} reread={reread} onClose={onClose} />;
  }

  const notFound = isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND');
  return (
    <Drawer open onClose={onClose} title="Calendar entry" footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {isLoading && <Skeleton lines={8} />}
      {notFound && <EmptyState title="This entry was not found." />}
      {error && !notFound && (
        <Alert tone="danger" title="We could not load this" action={<Button size="sm" variant="secondary" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>Try again</Button>}>
          {errorMessage(error)}
        </Alert>
      )}
    </Drawer>
  );
}
