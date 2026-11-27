import { formatRupees } from '@/utils/formatRupees';

export const validateCollection = (
  amount: number,
  total: number,
  needsReference: boolean,
  reference: string,
): { amount: string | null; reference: string | null } => ({
  amount:
    total === 0
      ? null
      : amount <= 0
        ? 'Enter the amount received.'
        : amount !== total
          ? `Amount received must be ${formatRupees(total)} for the chosen dues.`
          : null,
  reference: needsReference && reference.trim().length < 4 ? 'Enter the transaction or cheque number.' : null,
});
