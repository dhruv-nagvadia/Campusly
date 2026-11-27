import { isApiError } from '@/api/dto/common';
import { useGetSyllabusCheckQuery } from '@/api/endpoints/syllabusProgress';
import { Card } from '@/components/ui';
import { BoardCheck } from './BoardAlerts';

/**
 * Flow 14c-3, screen c13 addendum: the Daily check card under the settings form. It is the same block as on c8 (when the check runs, the lesson plan
 * counts and the next reminder, the last run, Run the check now). The card is left out when the server refuses the person.
 */
export function SettingsCheckCard({ schoolId }: { schoolId: string }) {
  const { data, error } = useGetSyllabusCheckQuery({ schoolId });
  if (!data && isApiError(error) && (error.status === 403 || error.data.code === 'NOT_ALLOWED')) return null;
  return (
    <Card>
      <BoardCheck schoolId={schoolId} />
    </Card>
  );
}
