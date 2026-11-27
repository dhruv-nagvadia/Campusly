import { useNavigate } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { Tabs, type TabItem } from '@/components/ui';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { MARKS_TABS, marksModerationPath, marksProgressPath, marksRegisterPath, marksSettingsPath, myMarksPath, type MarksTabKey } from '../../marksUi';
import styles from '../marksLock.module.css';

/**
 * The tab strip of the marks area (Flow 15b-2): Progress, Grace marks, Register, Settings. A teacher sees "My marks entry" and Register only; a trustee
 * sees Progress and Register (grace and settings are for the school). A page the caller may not open still shows its own refusal sentence.
 */
export function MarksTabs({ schoolId, current }: { schoolId: string; current: MarksTabKey }) {
  const navigate = useNavigate();
  const workspace = useAppSelector(selectActiveWorkspace);
  const isTeacher = workspace?.kind === 'school' && workspace.roleKey === 'teacher';
  const isSchool = workspace?.kind === 'school';
  const items: TabItem[] = MARKS_TABS.map((t) => ({
    id: t.key,
    label: t.key === 'progress' && isTeacher ? 'My marks entry' : t.label,
    hidden: (t.key === 'moderation' || t.key === 'settings') && (isTeacher || !isSchool),
  }));
  const go = (id: string) => {
    if (id === current) return;
    if (id === 'progress') navigate(isTeacher ? myMarksPath(schoolId) : marksProgressPath(schoolId));
    else if (id === 'moderation') navigate(marksModerationPath(schoolId));
    else if (id === 'register') navigate(marksRegisterPath(schoolId));
    else navigate(marksSettingsPath(schoolId));
  };
  return (
    <div className={styles.tabsWrap}>
      <Tabs items={items} value={current} onChange={go} label="Marks" />
    </div>
  );
}
