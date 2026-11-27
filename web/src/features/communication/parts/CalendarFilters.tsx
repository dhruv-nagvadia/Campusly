import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import type { CalendarItemType } from '@/api/dto/calendar';
import type { AudienceChoiceDto } from '@/api/dto/communication';
import { Button, Card, Select, TextField } from '@/components/ui';
import { cn } from '@/lib/cn';
import { ITEM_TYPE_LABELS, ITEM_TYPES } from '../calendarStaffUi';
import styles from '../calendar.module.css';

export interface CalendarFilterValues {
  type: CalendarItemType | '';
  classId: string;
  visibility: 'shown' | 'hidden' | '';
  search: string;
}

interface Props {
  values: CalendarFilterValues;
  classes: AudienceChoiceDto[];
  active: number;
  onType: (v: CalendarItemType | '') => void;
  onClass: (v: string) => void;
  onVisibility: (v: 'shown' | 'hidden' | '') => void;
  onSearch: (v: string) => void;
  onClear: () => void;
}

/** Type, Applies to, Shown to parents and a search box. They narrow the items and the chips only, never the tiles. On a phone they sit in a "Filters" disclosure. */
export function CalendarFilters({ values, classes, active, onType, onClass, onVisibility, onSearch, onClear }: Props) {
  const [open, setOpen] = useState(active > 0);
  return (
    <>
      <Button
        variant="secondary"
        className={styles.filterToggle}
        iconLeft={<SlidersHorizontal size={16} aria-hidden="true" />}
        aria-expanded={open}
        aria-controls="calendar-filters"
        onClick={() => setOpen((o) => !o)}
      >
        {active > 0 ? `Filters (${active})` : 'Filters'}
      </Button>
      <Card padded={false}>
        <div id="calendar-filters" className={cn(styles.filters, open && styles.filtersOpen)} role="search" aria-label="Filter the calendar">
          <Select
            label="Type"
            value={values.type}
            onChange={(e) => onType(e.target.value as CalendarItemType | '')}
            options={[{ value: '', label: 'All types' }, ...ITEM_TYPES.map((t) => ({ value: t, label: ITEM_TYPE_LABELS[t] }))]}
          />
          <Select label="Applies to" value={values.classId} onChange={(e) => onClass(e.target.value)} options={[{ value: '', label: 'All classes' }, ...classes.map((c) => ({ value: c.id, label: c.label }))]} />
          <Select
            label="Shown to parents"
            value={values.visibility}
            onChange={(e) => onVisibility(e.target.value as 'shown' | 'hidden' | '')}
            options={[
              { value: '', label: 'All' },
              { value: 'shown', label: 'Shown' },
              { value: 'hidden', label: 'Not shown' },
            ]}
          />
          <TextField label="Search" type="search" value={values.search} onChange={(e) => onSearch(e.target.value)} placeholder="Part of a title" autoComplete="off" />
          {active > 0 && (
            <div className={styles.filterActions}>
              <Button variant="secondary" onClick={onClear}>
                Clear filters
              </Button>
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
