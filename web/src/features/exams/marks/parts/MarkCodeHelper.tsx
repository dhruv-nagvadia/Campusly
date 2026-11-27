import { useState } from 'react';
import { Button } from '@/components/ui';
import { MARK_CODE_EFFECTS, MARK_CODES, type MarkCode } from '@/domain/marks';
import styles from '../marksSheet.module.css';

const NAMES: Record<MarkCode, string> = { AB: 'absent', ML: 'medical leave', EX: 'exempt' };

/**
 * Screen b4: the line above the grid that explains the three codes, with a chip for each. A chip puts its code in the cell that was last in focus; it keeps
 * the focus where it was (mouse down is not taken) so a teacher can go on typing.
 */
export function MarkCodeHelper({ disabled, onInsert }: { disabled: boolean; onInsert: (code: MarkCode) => void }) {
  const [effect, setEffect] = useState<MarkCode | null>(null);
  return (
    <div className={styles.helper}>
      <p className={styles.helperText}>Type a mark, or AB (absent), ML (medical leave), EX (exempt).</p>
      <div className={styles.helperChips} role="group" aria-label="Codes">
        {MARK_CODES.map((code) => (
          <Button
            key={code}
            variant="secondary"
            size="sm"
            disabled={disabled}
            aria-label={`Insert ${code}, ${NAMES[code]}`}
            title={MARK_CODE_EFFECTS[code]}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setEffect(code)}
            onMouseLeave={() => setEffect(null)}
            onFocus={() => setEffect(code)}
            onBlur={() => setEffect(null)}
            onClick={() => onInsert(code)}
          >
            {code}
          </Button>
        ))}
      </div>
      <p className={styles.helperEffect} aria-live="polite">
        {effect ? MARK_CODE_EFFECTS[effect] : ''}
      </p>
    </div>
  );
}
