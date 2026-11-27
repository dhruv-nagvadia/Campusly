import { CheckCircle2 } from 'lucide-react';
import type { ParentChildDto } from '@/api/dto/online';
import { Alert, Button, Card } from '@/components/ui';
import { rupeeText } from '@/domain/fees';
import { formatPaise } from '@/lib/format';
import { FeeLines } from './FeeLines';
import styles from './parent.module.css';

interface ChildFeesCardProps {
  child: ParentChildDto;
  ticked: number;
  onTicked: (count: number) => void;
  onToggle: (index: number) => void;
}

/** One child on Fees: the figures, a note when the child cannot be paid online, and the open lines to tick. */
export function ChildFeesCard({ child, ticked, onTicked, onToggle }: ChildFeesCardProps) {
  const hasLines = child.lines.length > 0;
  return (
    <Card aria-label={`Fees of ${child.name}`}>
      <div className={styles.stack}>
        <div className={styles.childHead}>
          <h2 className={styles.childName}>{child.name}</h2>
          <span className={styles.small}>{`Class ${child.className} · Admission no. ${child.admissionNo}`}</span>
        </div>

        <dl className={styles.figures}>
          <div className={styles.figure}>
            <dt>Due now</dt>
            <dd>{formatPaise(child.dueNow)}</dd>
          </div>
          <div className={styles.figure}>
            <dt>Total due</dt>
            <dd>{formatPaise(child.totalDue)}</dd>
          </div>
          {child.credit > 0 && (
            <div className={styles.figure}>
              <dt>Credit</dt>
              <dd>{formatPaise(child.credit)}</dd>
            </div>
          )}
        </dl>
        {child.credit > 0 && <p className={styles.small}>{`Credit ${rupeeText(child.credit)} is kept for the school counter. Online payments do not use credit.`}</p>}

        {child.note && <Alert tone={child.left ? 'info' : 'warning'}>{child.note}</Alert>}

        {!hasLines && !child.note && (
          <p className={styles.noDues}>
            <CheckCircle2 size={20} aria-hidden="true" />
            No fees due.
          </p>
        )}

        {hasLines && (
          <>
            {child.payable && (
              <div className={styles.pickTools}>
                <Button variant="ghost" size="sm" disabled={ticked === child.lines.length} onClick={() => onTicked(child.lines.length)}>
                  Select all dues
                </Button>
                <Button variant="ghost" size="sm" disabled={ticked === 0} onClick={() => onTicked(0)}>
                  Clear
                </Button>
                <span className={styles.small}>You pay the full balance of each line.</span>
              </div>
            )}
            <FeeLines childName={child.name} lines={child.lines} ticked={ticked} selectable={child.payable} onToggle={onToggle} />
          </>
        )}
      </div>
    </Card>
  );
}
