import { Select } from '@/components/ui';
import { YEAR_STATUS_LABELS } from '@/domain/academic';
import { useYearChoice } from '../useYearChoice';

/** Chooses the academic year a page shows. Hidden when the school has one year or none. */
export function YearPicker({ schoolId, className }: { schoolId: string; className?: string }) {
  const { years, year, setYear } = useYearChoice(schoolId);
  if (years.length < 2 || !year) return null;
  return (
    <Select
      className={className}
      label="Academic year"
      value={year.id}
      onChange={(e) => setYear(e.target.value)}
      options={years.map((y) => ({ value: y.id, label: `${y.name} (${YEAR_STATUS_LABELS[y.status]})` }))}
    />
  );
}
