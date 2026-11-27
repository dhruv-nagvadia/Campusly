import { FileQuestion } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { errorCode } from '@/api/dto/common';
import { useGetParentReceiptQuery } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { parentReceiptPath, RECEIPTS_PATH } from '../parts/parent/paths';
import styles from '../parts/parent/parent.module.css';
import sheetStyles from '../receipt.module.css';
import { Sheet } from './ReceiptPage';

/** Flow 12c, screen 18 (one receipt): the same printable sheet as the staff page, read only. The browser print gives the paper copy. */
export function ParentReceiptPage() {
  const { receiptId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetParentReceiptQuery(receiptId);
  useDocumentTitle(data ? `Receipt ${data.no}` : 'Receipt');

  if (error && errorCode(error) === 'NOT_FOUND') {
    return (
      <div className={styles.page}>
        <PageHeader title="Receipt" />
        <EmptyState icon={FileQuestion} title="This receipt was not found." actions={<ButtonLink to={RECEIPTS_PATH}>Back to Receipts</ButtonLink>} />
      </div>
    );
  }

  const cancelled = data?.status === 'Cancelled';
  const others = data?.samePayment ?? [];

  return (
    <div className={styles.page}>
      <div className="no-print">
        <PageHeader
          title={data ? `Receipt ${data.no}` : 'Receipt'}
          breadcrumb={[{ label: 'Receipts', to: RECEIPTS_PATH }, { label: data?.no ?? 'Receipt' }]}
          actions={
            <>
              <ButtonLink to={RECEIPTS_PATH} variant="secondary">
                Back
              </ButtonLink>
              <Button disabled={!data} onClick={() => window.print()}>
                Print or save as PDF
              </Button>
            </>
          }
        />
      </div>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && (
          <div className={sheetStyles.layout}>
            <div className={sheetStyles.sheets}>
              {/* The staff cancel request (number, reason) is not for the parent: the stamp and the note beside the sheet say it. */}
              <Sheet data={{ ...data, cancel: null }} />
            </div>
            <div className={`${sheetStyles.side} no-print`}>
              {cancelled && <Alert tone="danger">{data.cancel?.decidedAt ? `This receipt was cancelled on ${formatDate(data.cancel.decidedAt)}.` : 'This receipt was cancelled.'}</Alert>}
              {others.length > 0 && (
                <Card title="Paid together with">
                  <div className={sheetStyles.strip}>
                    {others.map((o) => (
                      <Link key={o.id} to={parentReceiptPath(o.id)}>
                        {o.no}
                      </Link>
                    ))}
                  </div>
                </Card>
              )}
              <p className={styles.muted}>To correct a receipt, contact the school office.</p>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
