import { useSearchParams } from 'react-router-dom';
import { useGetNotesOverviewQuery } from '@/api/endpoints/diaryNotes';
import { Tabs } from '@/components/ui';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from './noteLeaders.module.css';

export type DiaryTab = 'homework' | 'notes' | 'check' | 'behaviour';

/**
 * The tab strip of the Diary overview: Homework, Notes, Check before sending, Behaviour log. Homework is always there; Notes and Check appear when the server lets the
 * person read the notes overview (`can.check` for Check, `can.behaviour` for Behaviour log: allowed and switched on). The strip never works out a role itself: a role the server refuses simply sees Homework.
 */
export function DiaryTabStrip({ active }: { active: DiaryTab }) {
  const { schoolId } = useSchoolArea();
  const [, setParams] = useSearchParams();
  const overview = useGetNotesOverviewQuery({ schoolId });
  const showNotes = overview.data !== undefined || active === 'notes' || active === 'check' || active === 'behaviour';
  const showCheck = overview.data?.can.check === true || active === 'check';
  const showBehaviour = overview.data?.can.behaviour === true || active === 'behaviour';
  return (
    <div className={styles.strip}>
      <Tabs
        label="Diary sections"
        value={active}
        onChange={(id) => setParams(id === 'homework' ? {} : { tab: id }, { replace: true })}
        items={[
          { id: 'homework', label: 'Homework' },
          { id: 'notes', label: 'Notes', hidden: !showNotes },
          { id: 'check', label: 'Check before sending', hidden: !showCheck },
          { id: 'behaviour', label: 'Behaviour log', hidden: !showBehaviour },
        ]}
      />
    </div>
  );
}
