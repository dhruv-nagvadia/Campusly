import type { PaymentMethod } from '@/api/dto/billing';
import { Radio, RadioGroup, Select } from '@/components/ui';
import { PAYMENT_METHODS } from '../billingLabels';

export type DemoOutcome = 'success' | 'failed';

interface PayPanelProps {
  method: PaymentMethod;
  onMethod: (m: PaymentMethod) => void;
  outcome: DemoOutcome;
  onOutcome: (o: DemoOutcome) => void;
}

/**
 * How to pay. The gateway is not chosen yet (SRS phase 23), so the demo lets you pick the result of the
 * payment to test the failure screen; the real gateway will not show that last field.
 */
export function PayPanel({ method, onMethod, outcome, onOutcome }: PayPanelProps) {
  return (
    <>
      <RadioGroup legend="Pay with">
        {PAYMENT_METHODS.map((m) => (
          <Radio key={m.value} name="method" value={m.value} checked={method === m.value} onChange={() => onMethod(m.value)} label={m.label} />
        ))}
      </RadioGroup>
      <Select
        label="Demo only: result of the payment"
        value={outcome}
        onChange={(e) => onOutcome(e.target.value as DemoOutcome)}
        options={[
          { value: 'success', label: 'Payment goes through' },
          { value: 'failed', label: 'Payment fails' },
        ]}
        helper="Use this to see what happens when a payment fails. It disappears when the real gateway is connected."
      />
    </>
  );
}
