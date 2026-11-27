/** Routes and shared sentences of the parent pages of Flow 12c. */

export const FEES_PATH = '/parent/fees';
export const RECEIPTS_PATH = '/parent/receipts';
export const payPath = (orderId: string): string => `/parent/pay/${orderId}`;
export const parentReceiptPath = (receiptId: string): string => `${RECEIPTS_PATH}/${receiptId}`;

export const PARKED_NOTICE = 'Your payment reached the bank but could not be applied automatically. The school office will sort it out. Do not pay again.';
