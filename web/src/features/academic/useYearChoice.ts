import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { useGetYearsQuery } from '@/api/endpoints/academic';
import { yearChosen } from '@/features/ui/uiSlice';

/**
 * The academic year a person is looking at in a school: what they picked, else the Current year, else
 * the latest one. The pick is kept per school (and survives a refresh) in the ui slice.
 */
export function useYearChoice(schoolId: string) {
  const query = useGetYearsQuery(schoolId);
  const dispatch = useAppDispatch();
  const picked = useAppSelector((s) => s.ui.yearChoice[schoolId]);
  const years = query.data?.years ?? [];
  const year = years.find((y) => y.id === picked) ?? years.find((y) => y.status === 'current') ?? years[0];
  return {
    ...query,
    years,
    year,
    setYear: (yearId: string) => dispatch(yearChosen({ schoolId, yearId })),
  };
}
