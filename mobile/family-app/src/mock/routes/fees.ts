import { db } from '@/mock/db';
import { STUDENT, PARENT } from '@/mock/data/people';
import { MockHttpError } from '@/mock/mockError';
import { newId, nowIso, requireProfile } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { FeeReceipt, FeesSummary, PayFeesBody, PayFeesResponse, PaymentMethod } from '@/redux/api/fees/types';
import { formatRupees } from '@/utils/formatRupees';

const METHOD_LABEL: Record<PaymentMethod, string> = { upi: 'UPI', card: 'Card', netbanking: 'Net banking' };

export const feesSummary = (): FeesSummary => {
  const dueNow = db.instalments.filter((item) => item.status === 'due' || item.status === 'overdue');
  return {
    student: { id: STUDENT.id, shortLabel: `${STUDENT.firstName} · ${STUDENT.shortClass}` },
    totalDue: dueNow.reduce((sum, item) => sum + item.amount, 0),
    nextDueDate: dueNow.map((item) => item.dueDate).sort()[0] ?? null,
    paidThisYear: db.receipts.reduce((sum, receipt) => sum + receipt.amount, 0),
    instalments: db.instalments,
    receipts: [...db.receipts].sort((a, b) => b.paidOn.localeCompare(a.paidOn)),
  };
};

export const feesRoutes: Record<string, MockHandler> = {
  'GET /fees': (): FeesSummary => {
    requireProfile('parent');
    return feesSummary();
  },
  'GET /fees/receipt': (_body, params): FeeReceipt => {
    requireProfile('parent');
    const receipt = db.receipts.find((item) => item.id === params.id);
    if (!receipt) throw new MockHttpError(404, 'Receipt not found.');
    return receipt;
  },
  'POST /fees/pay': (body): PayFeesResponse => {
    requireProfile('parent');
    const { instalmentIds, method } = body as PayFeesBody;
    const chosen = db.instalments.filter((item) => instalmentIds.includes(item.id) && item.status !== 'paid');
    if (chosen.length === 0) throw new MockHttpError(422, 'Nothing to pay. This may already be paid.');
    const paidOn = nowIso();
    const id = newId('rcp');
    const receipt: FeeReceipt = {
      id,
      number: `BOP/26-27/${String(db.receiptSerial).padStart(4, '0')}`,
      paidOn,
      amount: chosen.reduce((sum, item) => sum + item.amount, 0),
      method: METHOD_LABEL[method],
      reference: `${METHOD_LABEL[method].toUpperCase()} ${String(Date.now()).slice(-12)}`,
      payer: PARENT.name,
      studentName: STUDENT.name,
      classLabel: `${STUDENT.classLabel} · Roll ${STUDENT.roll}`,
      items: chosen.map((item) => ({ title: item.title, amount: item.amount })),
    };
    db.receiptSerial += 1;
    db.receipts.unshift(receipt);
    chosen.forEach((item) => {
      item.status = 'paid';
      item.paidOn = paidOn;
      item.receiptId = id;
    });
    db.notifications.unshift({
      id: newId('n'),
      kind: 'fees',
      title: 'Payment received',
      body: `${formatRupees(receipt.amount)} for ${receipt.items.map((i) => i.title).join(', ')}. Receipt ${receipt.number}.`,
      at: paidOn,
      read: false,
      link: { screen: 'Fees' },
    });
    return { receiptId: id };
  },
};
