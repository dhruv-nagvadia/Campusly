import { useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useCheckHallTicketQuery } from '@/api/endpoints/examSheet';
import { Alert, Skeleton } from '@/components/ui';
import { PublicShell } from '@/features/admissions/public/PublicShell';
import { useDocumentTitle } from '@/lib/hooks';

/** a11 (public part): what the code on a printed hall ticket shows. The exam, the class and the version only: never the name of the student (R34). */
export function PublicHallTicketCheckPage() {
  const { token = '' } = useParams();
  useDocumentTitle('Hall ticket check');
  const { data, isLoading, error } = useCheckHallTicketQuery({ token }, { skip: !token });
  return (
    <PublicShell title="Hall ticket check" subtitle="Check that a printed hall ticket is genuine.">
      {!token ? (
        <Alert tone="warning">This link has no code.</Alert>
      ) : isLoading ? (
        <Skeleton lines={3} />
      ) : error || !data ? (
        <Alert tone="danger">{errorMessage(error)}</Alert>
      ) : data.valid ? (
        <Alert tone="success" title="Genuine hall ticket">{`${data.examName ?? 'Exam'}, ${data.classLabel ?? ''}. ${data.text}.`}</Alert>
      ) : (
        <Alert tone="danger" title="Not a current hall ticket">{data.text}</Alert>
      )}
    </PublicShell>
  );
}
