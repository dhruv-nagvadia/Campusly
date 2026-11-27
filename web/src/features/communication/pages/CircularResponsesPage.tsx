import { FileQuestion, Lock, SearchX } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import { useGetFormResultsQuery } from '@/api/endpoints/communicationForms';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import styles from '../responses.module.css';
import { ResponsesPanel } from '../parts/ResponsesPanel';

/** Flow 14a-2, screen A14: poll results or consent received for one circular, with close, downloads, print and paper consent. */
export function CircularResponsesPage() {
  const { schoolId } = useSchoolArea();
  const { circularId = '' } = useParams();
  const { data, error } = useGetFormResultsQuery({ schoolId, circularId });
  useDocumentTitle(data ? `Responses: ${data.title}` : 'Responses');
  const list = `/schools/${schoolId}/circulars`;
  const detail = `${list}/${circularId}`;
  const status = isApiError(error) ? error.status : 0;
  const back = (
    <ButtonLink to={detail} variant="secondary" size="sm">
      Back to the circular
    </ButtonLink>
  );

  const header = (
    <PageHeader
      title={data ? data.title : 'Responses'}
      {...(data ? { subtitle: `${data.number} · ${data.audienceLabel} · ${data.kind === 'poll' ? 'Poll' : 'Consent form'}` } : {})}
      breadcrumb={[{ label: 'Circulars', to: list }, { label: data ? data.number : 'Circular', to: detail }, { label: 'Responses' }]}
    />
  );

  if (!data && status === 404) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={SearchX} title="This circular was not found." actions={<ButtonLink to={list} variant="secondary" size="sm">Back to circulars</ButtonLink>} />
      </div>
    );
  }
  if (!data && status === 403) {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={Lock} title="You do not have access to these responses." actions={back}>
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }
  if (!data && errorCode(error) === 'NOT_A_FORM') {
    return (
      <div className={styles.page}>
        {header}
        <EmptyState icon={FileQuestion} title="This circular has no responses." actions={back}>
          Only a poll or a consent form has answers.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {header}
      <ResponsesPanel schoolId={schoolId} circularId={circularId} />
    </div>
  );
}
