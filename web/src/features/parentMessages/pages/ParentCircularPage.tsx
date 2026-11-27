import { FileQuestion } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetParentCircularQuery, useReadParentCircularMutation } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import styles from '../messages.module.css';
import { AttachmentList } from '../parts/AttachmentList';
import { CircularTags } from '../parts/CircularTags';
import { CircularText } from '../parts/CircularText';
import { FormAnswerBlock } from '../parts/FormAnswerBlock';
import { CIRCULARS_PATH, circularPath } from '../parts/paths';

const BACK = 'Back to Messages';

/** Flow 14a-1, screen a10: one circular in full. Opening it records the read for the family, once. The text is plain text, never HTML. */
export function ParentCircularPage() {
  const { circularId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetParentCircularQuery({ circularId });
  const [markRead] = useReadParentCircularMutation();
  const readFor = useRef<string | null>(null);
  useDocumentTitle(data ? data.title : 'Circular');

  // One read call per opening: it waits until the circular has loaded (so a not-found id never calls it).
  const loaded = Boolean(data);
  useEffect(() => {
    if (!loaded || readFor.current === circularId) return;
    readFor.current = circularId;
    void markRead({ circularId })
      .unwrap()
      .catch(() => undefined);
  }, [loaded, circularId, markRead]);

  if (error && isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND')) {
    return (
      <div className={styles.page}>
        <PageHeader title="Circular" />
        <EmptyState icon={FileQuestion} title="This circular was not found." actions={<ButtonLink to={CIRCULARS_PATH}>{BACK}</ButtonLink>} />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader
        title={data?.title ?? 'Circular'}
        breadcrumb={[{ label: 'Messages', to: CIRCULARS_PATH }, { label: data?.number ?? 'Circular' }]}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={styles.stack}>
            <CircularTags emergency={data.emergency} tag={data.tag} kind={data.kind} />
            <p className={styles.facts}>
              <span>{`${data.number} · ${data.senderLabel}`}</span>
              <span>{formatDateTime(data.at)}</span>
              {data.forLabel && <span>{`For ${data.forLabel}`}</span>}
            </p>
            {(data.withdrawnReason || data.tag === 'Withdrawn') && (
              <Alert tone="warning" title="Withdrawn by the school">
                {data.withdrawnReason ? `Reason: ${data.withdrawnReason}` : undefined}
              </Alert>
            )}
            {(data.corrects || data.correctedBy) && (
              <ul className={styles.links}>
                {data.corrects && (
                  <li>
                    {'This corrects: '}
                    <Link to={circularPath(data.corrects.id)}>{data.corrects.title}</Link>
                  </li>
                )}
                {data.correctedBy && (
                  <li>
                    {'Corrected by: '}
                    <Link to={circularPath(data.correctedBy.id)}>{data.correctedBy.title}</Link>
                  </li>
                )}
              </ul>
            )}
            <CircularText text={data.body} />
            <AttachmentList attachments={data.attachments} />
            {(data.kind === 'poll' || data.kind === 'consent') && <FormAnswerBlock key={data.id} circularId={data.id} />}
            <div className={styles.actions}>
              <ButtonLink to={CIRCULARS_PATH} variant="secondary">
                {BACK}
              </ButtonLink>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
