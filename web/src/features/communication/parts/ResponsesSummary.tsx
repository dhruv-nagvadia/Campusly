import type { FormResultsDto, FormSummaryDto } from '@/api/dto/communicationForms';
import { Badge, Card, ProgressBar } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import styles from '../responses.module.css';
import { dateText, num, unitOf } from './formText';

/** "Closes on 25 Oct 2026 at 11:59 pm", or when and by whom it closed. */
export function closingText(s: FormSummaryDto): string {
  if (s.status === 'open') return `Closes on ${dateText(s.closesOn)} at 11:59 pm`;
  if (s.closedAt === null) return 'Closed.';
  if (s.closedBy) return `Closed on ${formatDateTime(s.closedAt)} by ${s.closedBy}`;
  return `Closed on ${dateText(s.closesOn)} (the closing date)`;
}

/** The state of the form and the results: a bar per option for a poll, three counts for a consent form. */
export function ResponsesSummary({ data }: { data: FormResultsDto }) {
  const s = data.summary;
  const unit = (n: number) => unitOf(s.kind, n);
  const nobodyIn = s.total === 0;
  const left = Math.max(0, s.total - s.responded);

  return (
    <Card title="Results">
      <div className={styles.stack}>
        <p className={styles.stateLine}>
          <Badge tone={s.status === 'open' ? 'success' : 'neutral'}>{s.status === 'open' ? 'Open' : 'Closed'}</Badge>
          <span className={styles.body}>{closingText(s)}</span>
        </p>
        {s.status === 'closed' && <p className={styles.small}>{`A closed ${s.kind === 'poll' ? 'poll' : 'form'} cannot be opened again. Send a new one.`}</p>}

        {nobodyIn ? (
          <p className={styles.body}>Nobody is in this audience.</p>
        ) : (
          <>
            <p className={styles.headline}>{s.respondedText}</p>
            <ProgressBar value={s.responded} max={s.total} label={s.respondedText} tone="success" />
            {s.kind === 'poll' ? (
              <>
                {s.responded === 0 && <p className={styles.body}>Nobody has answered yet.</p>}
                <ul className={styles.bars} aria-label="Answers by option">
                  {s.options.map((o) => (
                    <li key={o.text} className={styles.bar}>
                      <span className={styles.barHead}>
                        <span className={styles.barName}>{o.text}</span>
                        <span className={styles.barValue}>{`${num(o.count)} ${unit(o.count)} · ${o.percent}%`}</span>
                      </span>
                      <ProgressBar value={o.percent} max={100} label={`${o.text}: ${o.percent} percent`} />
                    </li>
                  ))}
                </ul>
                <p className={styles.small}>{`${num(left)} ${unit(left)} ${left === 1 ? 'has' : 'have'} not answered. The percent is of the families that answered.`}</p>
              </>
            ) : (
              s.groups && (
                <>
                  <ul className={styles.counts} aria-label="Consent counts">
                    <li className={styles.count}>
                      <span className={styles.small}>Consent given</span>
                      <span className={styles.countValue}>{num(s.groups.consent)}</span>
                    </li>
                    <li className={styles.count}>
                      <span className={styles.small}>Consent not given</span>
                      <span className={styles.countValue}>{num(s.groups.noConsent)}</span>
                    </li>
                    <li className={styles.count}>
                      <span className={styles.small}>No answer</span>
                      <span className={styles.countValue}>{num(s.groups.noAnswer)}</span>
                    </li>
                  </ul>
                  <p className={styles.small}>A child with no answer by the closing date counts as no consent.</p>
                </>
              )
            )}
          </>
        )}
      </div>
    </Card>
  );
}
