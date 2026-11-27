import { FileQuestion } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetStudentNoticeQuery } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../messages.module.css';
import { AttachmentList } from '../parts/AttachmentList';
import { CircularTags } from '../parts/CircularTags';
import { CircularText } from '../parts/CircularText';
import { NOTICES_PATH } from '../parts/paths';

const BACK = 'Back to Notices';

/** Flow 14a-1, screen a12 (one notice): read only, no read receipt (nothing is called when it opens). The text is plain text, never HTML. */
export function StudentNoticePage() {
  const { circularId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetStudentNoticeQuery({ circularId });
  useDocumentTitle(data ? data.title : 'Notice');

  if (error && isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) {
    return (
      <div className={styles.page}>
        <PageHeader title="Notice" />
        <EmptyState icon={FileQuestion} title="This notice was not found." actions={<ButtonLink to={NOTICES_PATH}>{BACK}</ButtonLink>} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader title={data?.title ?? 'Notice'} breadcrumb={[{ label: 'Notices', to: NOTICES_PATH }, { label: data?.number ?? 'Notice' }]} />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={styles.stack}>
            <CircularTags emergency={data.emergency} tag={data.tag} />
            <p className={styles.facts}>
              <span>{`${data.number} · ${data.senderLabel}`}</span>
              <span>{formatDateTime(data.at)}</span>
            </p>
            {data.note && <Alert tone="info">{data.note}</Alert>}
            <CircularText text={data.body} />
            <AttachmentList attachments={data.attachments} />
            <div className={styles.actions}>
              <ButtonLink to={NOTICES_PATH} variant="secondary">
                {BACK}
              </ButtonLink>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
