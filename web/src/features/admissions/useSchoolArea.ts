import { useParams } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';

/** The school an admission page belongs to, and whether the person is a trustee (who gets a breadcrumb back to Schools). */
export function useSchoolArea() {
  const { schoolId = '' } = useParams();
  const workspace = useAppSelector(selectActiveWorkspace);
  return { schoolId, isTrust: workspace?.kind === 'trust' };
}
