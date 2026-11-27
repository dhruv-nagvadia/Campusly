import type { ReactNode } from 'react';
import type { ParentLineDto } from '@/api/dto/online';
import { Badge, Checkbox } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate, formatPaise } from '@/lib/format';
import styles from './parent.module.css';

interface FeeLinesProps {
  childName: string;
  lines: ParentLineDto[];
  /** How many lines from the top are ticked. */
  ticked: number;
  /** False when the child cannot be paid online: the lines are only shown. */
  selectable: boolean;
  onToggle: (index: number) => void;
}

function LineBadges({ line }: { line: ParentLineDto }) {
  if (!line.overdue && !line.fine) return null;
  return (
    <span className={styles.lineBadges}>
      {line.overdue && <Badge tone="danger">Overdue</Badge>}
      {line.fine && <Badge tone="warning">Late fine</Badge>}
    </span>
  );
}

/** The open lines of one child: a table from 640 up, stacked rows on a phone. A checkbox on every line when it can be paid online. */
export function FeeLines({ childName, lines, ticked, selectable, onToggle }: FeeLinesProps) {
  const name = (line: ParentLineDto, index: number): ReactNode =>
    selectable ? <Checkbox label={line.head} checked={index < ticked} onChange={() => onToggle(index)} /> : <span className={styles.wrapText}>{line.head}</span>;

  return (
    <>
      <div className={styles.linesWide}>
        <table className={styles.lineTable}>
          <caption className="sr-only">{`Open fees of ${childName}`}</caption>
          <thead>
            <tr>
              <th scope="col">Fee head</th>
              <th scope="col">Period</th>
              <th scope="col">Due date</th>
              <th scope="col" className={styles.right}>
                Amount
              </th>
              <th scope="col" className={styles.right}>
                Concession
              </th>
              <th scope="col" className={styles.right}>
                Paid
              </th>
              <th scope="col" className={styles.right}>
                Balance
              </th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.itemId} className={cn(selectable && i < ticked && styles.lineTicked)}>
                <td>{name(l, i)}</td>
                <td>{l.period}</td>
                <td className={styles.num}>{formatDate(l.due)}</td>
                <td className={cn(styles.right, styles.num)}>{formatPaise(l.amount)}</td>
                <td className={cn(styles.right, styles.num)}>{formatPaise(l.concession)}</td>
                <td className={cn(styles.right, styles.num)}>{formatPaise(l.paid)}</td>
                <td className={cn(styles.right, styles.num)}>
                  <strong>{formatPaise(l.balance)}</strong>
                </td>
                <td>
                  <LineBadges line={l} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={styles.linesNarrow} aria-label={`Open fees of ${childName}`}>
        {lines.map((l, i) => (
          <li key={l.itemId} className={cn(styles.lineCard, selectable && i < ticked && styles.lineTickedCard)}>
            <div className={styles.lineTop}>
              {name(l, i)}
              <strong className={styles.num}>{formatPaise(l.balance)}</strong>
            </div>
            <span className={styles.small}>{l.period}</span>
            <LineBadges line={l} />
            <dl className={styles.lineFacts}>
              <div>
                <dt>Due date</dt>
                <dd>{formatDate(l.due)}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{formatPaise(l.amount)}</dd>
              </div>
              <div>
                <dt>Concession</dt>
                <dd>{formatPaise(l.concession)}</dd>
              </div>
              <div>
                <dt>Paid</dt>
                <dd>{formatPaise(l.paid)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
