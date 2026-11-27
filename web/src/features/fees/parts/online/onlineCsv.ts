import type { OnlineOrderRowDto, SettlementRowDto } from '@/api/dto/online';
import { formatDate, formatDateTime } from '@/lib/format';
import { csvText } from '../duesBits';
import { methodLabel, rupees } from './onlineBits';

/** The orders as CSV, every column of the table. Amounts are in rupees; the mobile number stays masked, as on screen. */
export function ordersCsv(rows: OnlineOrderRowDto[]): string {
  const head = ['Date and time', 'Order', 'Parent', 'Mobile', 'Children', 'Method', 'Amount', 'Status', 'Gateway reference', 'Receipts'];
  const lines = rows.map((r) =>
    [
      csvText(formatDateTime(r.at)),
      csvText(r.no),
      csvText(r.parentName),
      csvText(r.maskedMobile),
      csvText(r.children.join('; ')),
      csvText(methodLabel(r.method)),
      rupees(r.amount),
      csvText(r.status),
      csvText(r.gatewayRef),
      csvText(r.receipts.map((c) => c.no).join('; ')),
    ].join(','),
  );
  return `${[head.join(','), ...lines].join('\n')}\n`;
}

/** The settlement batches as CSV with the order numbers of each batch. */
export function settlementsCsv(rows: SettlementRowDto[]): string {
  const head = ['Settlement date', 'Orders', 'Amount', 'Gateway fee', 'Net to bank', 'Status', 'Bank reference', 'Order numbers'];
  const lines = rows.map((r) =>
    [csvText(formatDate(r.date)), String(r.count), rupees(r.amount), rupees(r.fee), rupees(r.net), csvText(r.status), csvText(r.utr), csvText(r.orders.map((o) => o.no).join('; '))].join(','),
  );
  return `${[head.join(','), ...lines].join('\n')}\n`;
}
