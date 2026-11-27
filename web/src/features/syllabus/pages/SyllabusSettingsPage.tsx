import { useGetSyllabusSettingsQuery } from '@/api/endpoints/syllabus';
import { QueryState } from '@/components/layout/QueryState';
import { PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { SETTINGS_SUBTITLE } from '../parts/SettingsDraft';
import { SettingsCheckCard } from '../parts/SettingsCheckCard';
import { SettingsView } from '../parts/SettingsView';
import styles from '../syllabusSettings.module.css';

/** Flow 14c-1, screen c13: lesson plan, reminder and lag settings and the planned finish date. The Principal saves; others read. */
export function SyllabusSettingsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Syllabus settings');
  const { data, isLoading, error, refetch } = useGetSyllabusSettingsQuery({ schoolId });
  return (
    <div className={styles.page}>
      {!data && <PageHeader title="Syllabus settings" subtitle={SETTINGS_SUBTITLE} />}
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <>
            <SettingsView schoolId={schoolId} data={data} />
            <SettingsCheckCard schoolId={schoolId} />
          </>
        )}
      </QueryState>
    </div>
  );
}
