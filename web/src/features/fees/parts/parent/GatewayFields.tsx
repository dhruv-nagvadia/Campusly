import type { PayMethod } from '@/domain/onlinePay';
import { BANKS } from '@/domain/onlinePay';
import { Select, TextField } from '@/components/ui';

interface GatewayFieldsProps {
  method: PayMethod;
  upi: string;
  bank: string;
  upiError?: string | undefined;
  bankError?: string | undefined;
  disabled: boolean;
  onUpi: (value: string) => void;
  onBank: (value: string) => void;
}

/** What the test gateway asks for the method the parent picked. Card asks for nothing: card details are never asked or kept. */
export function GatewayFields({ method, upi, bank, upiError, bankError, disabled, onUpi, onBank }: GatewayFieldsProps) {
  if (method === 'UPI') {
    return (
      <TextField label="UPI id" value={upi} onChange={(e) => onUpi(e.target.value)} placeholder="name@bank" autoComplete="off" inputMode="email" helper="For example family@okhdfc. Any test id works." error={upiError} disabled={disabled} />
    );
  }
  if (method === 'Net banking') {
    return <Select label="Bank" value={bank} onChange={(e) => onBank(e.target.value)} options={BANKS.map((b) => ({ value: b, label: b }))} error={bankError} disabled={disabled} />;
  }
  return null;
}
