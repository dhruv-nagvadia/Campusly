import type { ReceiptRowDto } from '@/api/dto/collection';
import { Badge, type BadgeTone } from '@/components/ui';
import type { ReceiptStatus } from '@/domain/collection';

/** Small pieces shared by the receipt screens (1, 3, 4, 5): the status badge and the CSV safe cell. */

const TONE: Record<ReceiptStatus, BadgeTone> = {
  Valid: 'success',
  'Cancel requested': 'warning',
  Cancelled: 'neutral',
  'Cheque bounced': 'danger',
};

/** The status of a receipt as a badge. A valid cheque receipt whose cheque is not cleared also says "Cheque pending". */
export function ReceiptStatusBadge({ status, chequePending }: { status: ReceiptStatus; chequePending?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
      <Badge tone={TONE[status]}>{status}</Badge>
      {chequePending && status !== 'Cheque bounced' && status !== 'Cancelled' && <Badge tone="info">Cheque pending</Badge>}
    </span>
  );
}

/** Where a receipt opens. `print` opens it and starts the browser print dialog. */
export const receiptPath = (schoolId: string, receiptId: string, print = false): string => `/schools/${schoolId}/fees/receipts/${receiptId}${print ? '?print=1' : ''}`;

/** The route of the counter, with a student fixed when given. */
export const collectPath = (schoolId: string, studentId?: string): string => `/schools/${schoolId}/fees/collect${studentId ? `?student=${studentId}` : ''}`;

export type ReceiptRef = Pick<ReceiptRowDto, 'id' | 'no'>;
