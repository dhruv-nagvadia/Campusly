import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { ConsentPrintDto } from '@/api/dto/communicationForms';
import { formatDateTime } from '@/lib/format';
import styles from '../consentPrint.module.css';
import { dateText } from './formText';

interface Props {
  data: ConsentPrintDto;
  onDone: () => void;
}

/**
 * The consent list in three groups, on paper only (US-29-07). It is drawn outside the app root; while the print dialog is open the app root is
 * hidden, so only the list is printed. It opens the print dialog once, then calls `onDone` so the sheet is taken away again.
 */
export function ConsentPrintSheet({ data, onDone }: Props) {
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const root = document.getElementById('root');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      root?.classList.remove('no-print');
      window.removeEventListener('afterprint', finish);
      done.current();
    };
    root?.classList.add('no-print');
    window.addEventListener('afterprint', finish);
    // One tick so the sheet is in the page before the dialog opens; print() waits for the dialog to close.
    const t = setTimeout(() => {
      window.print();
      finish();
    }, 50);
    return () => {
      clearTimeout(t);
      finished = true;
      root?.classList.remove('no-print');
      window.removeEventListener('afterprint', finish);
    };
  }, []);

  return createPortal(
    <section className={`${styles.printOnly} ${styles.sheet}`} aria-hidden="true">
      <h1 className={styles.title}>Consent list</h1>
      <dl className={styles.facts}>
        <div>
          <dt>School</dt>
          <dd>{data.schoolName}</dd>
        </div>
        <div>
          <dt>Form</dt>
          <dd>{`${data.number}: ${data.title}`}</dd>
        </div>
        <div>
          <dt>For</dt>
          <dd>{data.audienceLabel}</dd>
        </div>
        <div>
          <dt>Closing</dt>
          <dd>{data.closedAt !== null ? `Closed on ${formatDateTime(data.closedAt)}` : `Closes on ${dateText(data.closesOn)}`}</dd>
        </div>
        <div>
          <dt>List prepared</dt>
          <dd>{formatDateTime(data.printedAt)}</dd>
        </div>
      </dl>
      {data.groups.map((g) => (
        <div key={g.key} className={styles.group}>
          <h2 className={styles.groupTitle}>{`${g.label} (${g.count})`}</h2>
          {g.rows.length === 0 ? (
            <p>Nobody in this group.</p>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Roll</th>
                  <th scope="col">Student</th>
                  <th scope="col">Class and division</th>
                  <th scope="col">Guardian</th>
                  <th scope="col">Answered</th>
                </tr>
              </thead>
              <tbody>
                {g.rows.map((r, i) => (
                  <tr key={`${r.studentName}-${i}`}>
                    <td>{r.rollNo ?? ''}</td>
                    <td>{r.studentName}</td>
                    <td>{r.divisionLabel}</td>
                    <td>{r.guardianLabel}</td>
                    <td>{r.at !== null ? `${formatDateTime(r.at)}${r.office ? ', Recorded by office' : ''}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
      <p className={styles.sign}>
        <span>
          Trip in charge: <span className={styles.blank} />
        </span>
        <span>
          Signature: <span className={styles.blank} />
        </span>
      </p>
    </section>,
    document.body,
  );
}
