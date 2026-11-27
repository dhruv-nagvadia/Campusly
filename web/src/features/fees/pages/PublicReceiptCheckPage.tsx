import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import { useCheckReceiptQuery } from '@/api/endpoints/collection';
import { Alert, Skeleton } from '@/components/ui';
import { PublicShell } from '@/features/admissions/public/PublicShell';
import { rupeeText } from '@/domain/fees';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';

/** Flow 12, screen 3 (public part): what the QR on a printed receipt shows. The number, the amount, the date and the school only: no name of a child. */
export function PublicReceiptCheckPage() {
  const [params] = useSearchParams();
  const no = params.get('no') ?? '';
  useDocumentTitle('Receipt check');
  const { data, isLoading, error } = useCheckReceiptQuery({ no }, { skip: !no });
  return (
    <PublicShell school={data?.school} title="Receipt check" subtitle="Check that a printed fee receipt is genuine.">
      {!no ? (
        <Alert tone="warning">This link has no receipt number.</Alert>
      ) : isLoading ? (
        <Skeleton lines={3} />
      ) : error || !data ? (
        <Alert tone="danger">{errorMessage(error)}</Alert>
      ) : data.status === 'Cancelled' ? (
        <Alert tone="danger" title="Cancelled receipt">{`Receipt ${data.no} of ${rupeeText(data.amount)} issued on ${formatDate(data.date)} by ${data.school} was cancelled.`}</Alert>
      ) : data.status === 'Cheque bounced' ? (
        <Alert tone="warning" title="Cheque bounced">{`Receipt ${data.no} of ${rupeeText(data.amount)} issued on ${formatDate(data.date)} by ${data.school}: the cheque was returned by the bank.`}</Alert>
      ) : (
        <Alert tone="success" title="Valid receipt">{`Valid receipt ${data.no} of ${rupeeText(data.amount)} issued on ${formatDate(data.date)} by ${data.school}.`}</Alert>
      )}
    </PublicShell>
  );
}
