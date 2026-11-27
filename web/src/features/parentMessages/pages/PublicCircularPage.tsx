import { RotateCw } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { isApiError } from '@/api/dto/common';
import { useGetPublicCircularQuery } from '@/api/endpoints/communication';
import { Alert, Button, Skeleton } from '@/components/ui';
import { PublicShell } from '@/features/admissions/public/PublicShell';
import { formatDateTime } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { CircularTags } from '../parts/CircularTags';
import { CircularText } from '../parts/CircularText';

/**
 * Flow 14a-1, screen a11: the page a guardian reaches from the link in a WhatsApp, SMS or email message. No sign-in; read only.
 * A token that does not exist shows no data at all. Answering and attachments need the app.
 */
export function PublicCircularPage() {
  const { token = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetPublicCircularQuery({ token });
  useDocumentTitle(data ? data.title : 'Circular');

  if (isLoading) {
    return (
      <PublicShell title="Circular">
        <Skeleton lines={5} />
      </PublicShell>
    );
  }
  if (error || !data) {
    const invalid = isApiError(error) && (error.status === 404 || error.data.code === 'NOT_FOUND');
    return (
      <PublicShell title="Circular">
        {invalid ? (
          <Alert tone="danger" title="This link is not valid.">
            Ask the school office to send it again.
          </Alert>
        ) : (
          <Alert
            tone="danger"
            title="We could not load this"
            action={
              <Button variant="secondary" size="sm" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={() => void refetch()}>
                Try again
              </Button>
            }
          >
            Please try again in a moment.
          </Alert>
        )}
      </PublicShell>
    );
  }
  return (
    <PublicShell school={data.schoolName} title={data.title} subtitle={formatDateTime(data.at)}>
      <CircularTags emergency={data.emergency} tag={data.tag} />
      <CircularText text={data.body} />
      {data.appNote && <Alert tone="info">{data.appNote}</Alert>}
    </PublicShell>
  );
}
