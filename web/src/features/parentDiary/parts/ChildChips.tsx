import type { ParentDiaryChildDto } from '@/api/dto/diary';
import { Tabs } from '@/components/ui';
import styles from '../parentDiary.module.css';
import { dueCountText, newNotesText } from './helpers';

interface ChildChipsProps {
  kids: ParentDiaryChildDto[];
  current: ParentDiaryChildDto;
  onChange: (studentId: string) => void;
  /** Which tab the chips sit on: the count after each name and the line under it follow it. Homework is the default. */
  view?: 'homework' | 'notes';
}

/** The family's children as a tab strip (only when there are two or more) with the count after each name (homework due, or new notes), and one line that names the chosen child in words. */
export function ChildChips({ kids, current, onChange, view = 'homework' }: ChildChipsProps) {
  const countOf = (c: ParentDiaryChildDto): number => (view === 'notes' ? c.newNotes : c.homeworkDue);
  return (
    <div className={styles.stack}>
      {kids.length > 1 && <Tabs label="Choose a child" items={kids.map((c) => ({ id: c.studentId, label: c.name, ...(countOf(c) > 0 ? { count: countOf(c) } : {}) }))} value={current.studentId} onChange={onChange} />}
      <p className={styles.childLine}>
        <span className={styles.childName}>{current.name}</span>
        <span className={styles.muted}>{`Class ${current.divisionLabel} · ${view === 'notes' ? newNotesText(current.newNotes) : dueCountText(current.homeworkDue)}`}</span>
      </p>
    </div>
  );
}
