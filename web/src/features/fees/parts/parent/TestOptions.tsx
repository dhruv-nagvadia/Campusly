import { Button } from '@/components/ui';
import { OUTCOME_LABELS, type GatewayOutcome } from '@/domain/onlinePay';
import styles from './parent.module.css';

const OPTIONS: GatewayOutcome[] = ['delayed', 'twice', 'wrong_amount', 'bad_signature'];

interface TestOptionsProps {
  busy: GatewayOutcome | null;
  disabled: boolean;
  onRun: (outcome: GatewayOutcome) => void;
}

/** The closed "Test options" section: the four ways a payment can go wrong between the gateway and the school. */
export function TestOptions({ busy, disabled, onRun }: TestOptionsProps) {
  return (
    <details className={styles.testOptions}>
      <summary>Test options</summary>
      <div className={styles.testOptionsBody}>
        <p className={styles.small}>These take the payment, then send the school a confirmation that goes wrong in the way the button says. They are for testing only.</p>
        {OPTIONS.map((o) => (
          <Button key={o} variant="secondary" fullWidth loading={busy === o} disabled={disabled} onClick={() => onRun(o)}>
            {OUTCOME_LABELS[o]}
          </Button>
        ))}
      </div>
    </details>
  );
}
