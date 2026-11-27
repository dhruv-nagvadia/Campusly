import { useGetCommunicationRulesQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { RulesCredits } from '../parts/RulesCredits';
import { RulesView } from '../parts/RulesView';
import styles from '../parts/Rules.module.css';

/** Flow 14a-1, screen a4: when messages go out, who may send, reminders and files, plus the message credits. The Principal saves; others read. */
export function CommunicationRulesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Communication rules');
  const { data, isLoading, error, refetch } = useGetCommunicationRulesQuery({ schoolId });
  return (
    <div className={styles.page}>
      {!data && <PageHeader title="Communication rules" subtitle="Set when messages go out, who may send them, and how many reminders and files are allowed." />}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <RulesView schoolId={schoolId} data={data} credits={<RulesCredits schoolId={schoolId} />} />}
      </QueryState>
    </div>
  );
}
