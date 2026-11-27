import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { Tabs, type TabItem } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { RESULTS_TABS, resultsBoardPath, resultsRechecksPath, resultsRemarksPath, resultsSettingsPath, resultsTrackerPath, type ResultsTabKey } from '../resultsUi';
import styles from '../results.module.css';

/** The tabs a role sees: a Teacher Tracker, Remarks and Re-checks; the Principal and the exam cell all five; a Trustee and the office Classes only. */
function visibleTabs(roleKey: string | null, kind: string | null): readonly ResultsTabKey[] {
  if (kind !== 'school') return ['classes'];
  if (roleKey === 'teacher') return ['tracker', 'remarks', 'rechecks'];
  if (roleKey === 'administrative_officer' || roleKey === 'trustee') return ['classes'];
  return ['classes', 'tracker', 'remarks', 'rechecks', 'settings'];
}

interface Props {
  schoolId: string;
  current: ResultsTabKey;
  /** The exam the person is looking at: carried to the other tabs. */
  examId?: string | null;
}

/** The tab strip of the results area (Flow 15c-1): Classes, Tracker, Remarks, Re-checks, What parents see. A page the caller may not open still shows its own refusal sentence. */
export function ResultsTabs({ schoolId, current, examId }: Props) {
  const navigate = useNavigate();
  const workspace = useAppSelector(selectActiveWorkspace);
  const allowed = visibleTabs(workspace?.roleKey ?? null, workspace?.kind ?? null);
  const items: TabItem[] = RESULTS_TABS.map((t) => ({ id: t.key, label: t.label, hidden: !allowed.includes(t.key) && t.key !== current }));
  const query = examId ? `exam=${examId}` : '';
  const go = (id: string) => {
    if (id === current) return;
    if (id === 'classes') navigate(resultsBoardPath(schoolId, query));
    else if (id === 'tracker') navigate(resultsTrackerPath(schoolId, undefined, query));
    else if (id === 'remarks') navigate(resultsRemarksPath(schoolId, query));
    else if (id === 'rechecks') navigate(resultsRechecksPath(schoolId, query));
    else navigate(resultsSettingsPath(schoolId));
  };
  return (
    <div className={styles.tabsWrap}>
      <Tabs items={items} value={current} onChange={go} label="Results" />
    </div>
  );
}
