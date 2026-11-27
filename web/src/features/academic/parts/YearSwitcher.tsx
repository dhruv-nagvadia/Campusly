import { Select } from '@/components/ui';
import { YEAR_STATUS_LABELS } from '@/domain/academic';
import { useYearChoice } from '../useYearChoice';
import styles from '../academic.module.css';

/**
 * The academic year the person looks at, in the top bar. Shown to people who work in a school and
 * hidden on phones (each page has its own year choice there). Defaults to the Current year.
 */
export function YearSwitcher({ schoolId }: { schoolId: string }) {
  const { years, year, setYear } = useYearChoice(schoolId);
  if (years.length < 2 || !year) return null;
  return (
    <div className={styles.switcher}>
      <Select label="Academic year" hideLabel value={year.id} onChange={(e) => setYear(e.target.value)} options={years.map((y) => ({ value: y.id, label: `${y.name} (${YEAR_STATUS_LABELS[y.status]})` }))} />
    </div>
  );
}
