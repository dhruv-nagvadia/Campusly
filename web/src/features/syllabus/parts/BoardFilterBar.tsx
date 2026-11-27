import type { ProgressFilterOptionsDto } from '@/api/dto/syllabusProgress';
import { Button, Select, TextField } from '@/components/ui';
import { STATUS_FILTERS } from '../progressUi';
import { SORTS, type BoardFilters } from './boardFilters';
import styles from '../board.module.css';

interface Props {
  label: string;
  options: ProgressFilterOptionsDto;
  filters: BoardFilters;
  onChange: (patch: Partial<Record<keyof BoardFilters, string>>) => void;
  onClear: () => void;
  filtered: boolean;
  today: string;
  /** The first day of the year, when the page knows it (the report leaves the check to the server). */
  yearStart?: string;
  /** The problem with the as-of date, from the page or the server. */
  asOfError: string | null;
  /** Show the Sort box (the board has it, the report does not). */
  withSort?: boolean;
}

const all = (text: string) => ({ value: '', label: text });

/** Class, subject, teacher, status, as-of date (and sort): the filter bar of the progress board and the coverage report. */
export function BoardFilterBar({ label, options, filters, onChange, onClear, filtered, today, yearStart, asOfError, withSort }: Props) {
  return (
    <>
      <form className={styles.filters} role="search" aria-label={label} onSubmit={(e) => e.preventDefault()}>
        <Select label="Class" value={filters.classId} onChange={(e) => onChange({ classId: e.target.value })} options={[all('All classes'), ...options.classes.map((c) => ({ value: c.id, label: c.label }))]} />
        <Select label="Subject" value={filters.subjectId} onChange={(e) => onChange({ subjectId: e.target.value })} options={[all('All subjects'), ...options.subjects.map((c) => ({ value: c.id, label: c.label }))]} />
        <Select label="Teacher" value={filters.teacherId} onChange={(e) => onChange({ teacherId: e.target.value })} options={[all('All teachers'), ...options.teachers.map((c) => ({ value: c.id, label: c.label }))]} />
        <Select label="Status" value={filters.status} onChange={(e) => onChange({ status: e.target.value })} options={STATUS_FILTERS} />
        <TextField
          label="As of"
          type="date"
          value={filters.asOf}
          {...(yearStart ? { min: yearStart } : {})}
          max={today}
          onChange={(e) => onChange({ asOf: e.target.value })}
          helper={filters.asOf === '' ? 'Today. Pick an earlier day to see how it stood then.' : undefined}
          {...(asOfError ? { error: asOfError } : {})}
        />
        {withSort && <Select label="Sort by" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value })} options={SORTS} />}
      </form>
      {filtered && (
        <div className={styles.filterActions}>
          <Button size="sm" variant="secondary" onClick={onClear}>
            Clear filters
          </Button>
        </div>
      )}
    </>
  );
}
