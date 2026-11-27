import type { MarkSheetSaveResultDto } from '@/api/dto/marks';
import { Alert } from '@/components/ui';
import { clock, valueWords } from '../marksGridUi';
import styles from '../marks.module.css';

const marksWord = (n: number): string => `${n} ${n === 1 ? 'mark' : 'marks'}`;

/**
 * Screen b4: what the server says about a save besides "saved". Later write wins per cell (MD4), so nothing blocks; the person is told which marks of
 * somebody else they replaced, who else saved while they were typing, and which marks were kept because they were saved more recently (M36).
 */
export function SaveNotices({ result }: { result: MarkSheetSaveResultDto }) {
  const { overwritten, otherSaves, keptNewer } = result;
  if (overwritten.length === 0 && otherSaves.length === 0 && keptNewer.length === 0) return null;
  const names = [...new Set(overwritten.map((o) => o.theirName))];
  const first = overwritten[0];
  const headline =
    first && names.length === 1 ? `You replaced ${marksWord(overwritten.length)} saved by ${first.theirName} at ${clock(first.theirAt)}.` : `You replaced ${marksWord(overwritten.length)} saved by ${names.join(' and ')}.`;
  return (
    <div className={styles.stack}>
      {overwritten.length > 0 && (
        <Alert tone="info" title={headline}>
          <ul className={styles.list}>
            {overwritten.map((o) => (
              <li key={`${o.studentId}-${o.componentId}`} className={styles.listItem}>
                {`${o.studentName}, ${o.componentName}: ${o.theirName} had ${valueWords(o.theirValue)}, you saved ${valueWords(o.yourValue)}.`}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {otherSaves.length > 0 && (
        <Alert tone="info">
          <ul className={styles.list}>
            {otherSaves.map((s) => (
              <li key={`${s.byName}-${s.at}`} className={styles.listItem}>
                {`${s.byName} saved this sheet at ${clock(s.at)} while you were typing (${marksWord(s.cells)}).`}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      {keptNewer.length > 0 && (
        <Alert tone="info" title={`${marksWord(keptNewer.length)} ${keptNewer.length === 1 ? 'was' : 'were'} kept because ${keptNewer.length === 1 ? 'it was' : 'they were'} saved more recently.`}>
          <ul className={styles.list}>
            {keptNewer.map((k) => (
              <li key={`${k.studentId}-${k.componentId}`} className={styles.listItem}>
                {`${k.studentName}, ${k.componentName}: ${valueWords(k.keptValue)}, saved at ${clock(k.keptAt)}.`}
              </li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  );
}
