import { useSearchParams } from 'react-router-dom';
import type { ProgressStatusFilter } from '@/api/dto/syllabusProgress';
import type { ProgressFilterArgs } from '@/api/endpoints/syllabusProgress';
import { asStatusFilter, DATE_RE } from '../progressUi';

export type SortKey = 'lag' | 'class' | 'teacher' | 'covered';

export const SORTS: { value: SortKey; label: string }[] = [
  { value: 'lag', label: 'Most behind first' },
  { value: 'class', label: 'Class and subject' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'covered', label: 'Least covered first' },
];

export interface BoardFilters {
  classId: string;
  subjectId: string;
  teacherId: string;
  status: ProgressStatusFilter;
  asOf: string;
  sort: SortKey;
}

const asSort = (v: string | null): SortKey => SORTS.find((s) => s.value === v)?.value ?? 'lag';

/** The filters of the progress board and the coverage report, kept in the address bar so a view can be shared and reloaded. */
export function useBoardFilters() {
  const [params, setParams] = useSearchParams();
  const filters: BoardFilters = {
    classId: params.get('classId') ?? '',
    subjectId: params.get('subjectId') ?? '',
    teacherId: params.get('teacherId') ?? '',
    status: asStatusFilter(params.get('status')),
    asOf: params.get('asOf') ?? '',
    sort: asSort(params.get('sort')),
  };
  const go = (patch: Partial<Record<keyof BoardFilters, string>>) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v && v !== 'all' && !(k === 'sort' && v === 'lag')) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true },
    );
  /** Sort is a view setting, not a filter: it is not cleared and does not count as filtered. */
  const filtered = filters.classId !== '' || filters.subjectId !== '' || filters.teacherId !== '' || filters.status !== 'all' || filters.asOf !== '';
  const clear = () => go({ classId: '', subjectId: '', teacherId: '', status: 'all', asOf: '' });
  return { filters, go, clear, filtered };
}

/** What goes to the server. An as-of date that is not a whole date, or that the page already refused, is left out. */
export function filterArgs(schoolId: string, f: BoardFilters, asOfOk: boolean): ProgressFilterArgs {
  return {
    schoolId,
    ...(f.classId ? { classId: f.classId } : {}),
    ...(f.subjectId ? { subjectId: f.subjectId } : {}),
    ...(f.teacherId ? { teacherId: f.teacherId } : {}),
    ...(f.status !== 'all' ? { status: f.status } : {}),
    ...(asOfOk && DATE_RE.test(f.asOf) ? { asOf: f.asOf } : {}),
  };
}
