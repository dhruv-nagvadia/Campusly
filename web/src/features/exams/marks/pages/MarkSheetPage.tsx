import { useParams } from 'react-router-dom';
import { useGetMarkSheetQuery } from '@/api/endpoints/marks';
import { ButtonLink, PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { myMarksPath } from '../../marksUi';
import { MarkSheetView } from '../parts/MarkSheetView';
import { isRefused, MarksQueryState } from '../parts/MarksQueryState';
import page from '../marks.module.css';

/** Flow 15b-1, screen b4 (route `/schools/:schoolId/exams/marks/sheets/:sheetId`): the marks grid of one sheet. Dialogs b5 and b6 and drawer b15 are `?panel=` states of this page. */
export function MarkSheetPage() {
  const { schoolId } = useSchoolArea();
  const { sheetId = '' } = useParams();
  useDocumentTitle('Marks sheet');
  const { data, isLoading, error, refetch } = useGetMarkSheetQuery({ schoolId, sheetId });
  return (
    <div className={page.page}>
      {(!data || isRefused(error)) && <PageHeader title="Marks sheet" subtitle="Type the marks of each student, save a draft and submit." />}
      <MarksQueryState
        loading={isLoading}
        error={data ? undefined : error}
        retry={() => void refetch()}
        lines={10}
        deniedActions={<ButtonLink to={myMarksPath(schoolId)}>My marks entry</ButtonLink>}
      >
        {data && <MarkSheetView key={data.id} schoolId={schoolId} data={data} refetch={() => refetch().unwrap()} />}
      </MarksQueryState>
    </div>
  );
}
