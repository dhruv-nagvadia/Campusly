import { useNavigate } from 'react-router-dom';
import { Select, Tabs } from '@/components/ui';
import type { ExamYearChoiceDto } from '@/api/dto/exams';
import { YEAR_STATUS_LABELS } from '@/domain/academic';
import { EXAM_TABS, type ExamTabKey } from '../examsUi';
import styles from '../exams.module.css';

/** The tab strip of the exam pages (Exams, Grading scales, Term formula, Exam settings). The setup tabs show only when the person may view the setup. */
export function ExamTabs({ schoolId, active, viewSetup, yearId }: { schoolId: string; active: ExamTabKey; viewSetup: boolean; yearId?: string }) {
  const navigate = useNavigate();
  const query = yearId ? `year=${encodeURIComponent(yearId)}` : '';
  if (!viewSetup) return null;
  return (
    <div className={styles.tabsWrap}>
      <Tabs
        label="Exam pages"
        value={active}
        items={EXAM_TABS.map((t) => ({ id: t.key, label: t.label }))}
        onChange={(key) => {
          const tab = EXAM_TABS.find((t) => t.key === key);
          if (tab && key !== active) navigate(tab.path(schoolId, query));
        }}
      />
    </div>
  );
}

/** The year picker: the Current year by default; Upcoming and Closed years are listed with their status. */
export function ExamYearSelect({ years, value, onChange, disabled }: { years: ExamYearChoiceDto[]; value: string; onChange: (yearId: string) => void; disabled?: boolean }) {
  return (
    <Select
      className={styles.yearSelect}
      label="Academic year"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      options={years.map((y) => ({ value: y.id, label: `${y.name} (${YEAR_STATUS_LABELS[y.status] ?? y.status})` }))}
    />
  );
}
