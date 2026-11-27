import type { NoticeDto } from '@/api/dto/dues';
import { formatDate, formatPaise } from '@/lib/format';
import styles from '../notice.module.css';

interface NoticeLetterProps {
  notice: NoticeDto;
  payBy: string;
  printedBy: string;
}

/** One demand notice to a parent: what is overdue and by when to pay. The printed part, one letter per A4 page. */
export function NoticeLetter({ notice: n, payBy, printedBy }: NoticeLetterProps) {
  return (
    <article className={styles.letter} aria-label={`Demand notice for ${n.childName}`}>
      <div className={styles.head}>
        <span className={styles.schoolName}>{n.school.name}</span>
        {n.school.address && <span className={styles.muted}>{n.school.address}</span>}
        {n.school.phone && <span className={styles.muted}>{n.school.phone}</span>}
      </div>
      <span className={`${styles.muted} ${styles.date}`}>{`Date: ${formatDate(n.date)}`}</span>
      <p className={styles.to}>
        <strong>{n.parentName || 'Parent or guardian'}</strong>
        <span>
          {'To the parent or guardian of '}
          <strong>{n.childName}</strong>
          {`, Class ${n.className}, Admission no. ${n.admissionNo}`}
        </span>
      </p>
      <h2 className={styles.subject}>Fee reminder: overdue fees</h2>
      <div className={styles.tableWrap}>
        <table className={styles.lines}>
          <caption className="sr-only">{`Overdue fees of ${n.childName}`}</caption>
          <thead>
            <tr>
              <th scope="col">Fee</th>
              <th scope="col">Period</th>
              <th scope="col">Due date</th>
              <th scope="col" className={styles.money}>
                Amount due
              </th>
            </tr>
          </thead>
          <tbody>
            {n.lines.map((l, i) => (
              <tr key={`${l.fee}-${l.due}-${i}`}>
                <td>{l.fine ? 'Late fine' : l.fee}</td>
                <td>{l.period}</td>
                <td>{formatDate(l.due)}</td>
                <td className={styles.money}>{formatPaise(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Total overdue
              </th>
              <td className={styles.money}>{formatPaise(n.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {n.credit > 0 && <p className={styles.credit}>{`Credit held ${formatPaise(n.credit)}`}</p>}
      <p className={styles.body}>
        {`Please pay ${formatPaise(n.total)} on or before ${formatDate(payBy)} at the school counter. If you have already paid, please ignore this notice and show the receipt at the office.`}
      </p>
      <div className={styles.foot}>
        <span>Computer generated notice. No signature required.</span>
        <span className={styles.muted}>{`${n.school.name}. Printed by ${printedBy} on ${formatDate(n.date)}.`}</span>
      </div>
    </article>
  );
}
