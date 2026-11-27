import type { UnitInputDto } from '@/api/dto/syllabus';
import { plural } from '../syllabusUi';
import styles from './TreePreview.module.css';

/** A read-only outline of units, chapters (with periods) and topics, one fold per unit. Used by the template picker and the import check. */
export function TreePreview({ units, label }: { units: UnitInputDto[]; label: string }) {
  if (units.length === 0) return <p className={styles.empty}>Nothing to show.</p>;
  return (
    <div className={styles.tree} role="group" aria-label={label}>
      {units.map((u, ui) => (
        <details key={`${ui}-${u.name}`} className={styles.unit}>
          <summary className={styles.summary}>
            <span className={styles.unitName}>{u.name}</span>
            <span className={styles.meta}>{plural(u.chapters.length, 'chapter')}</span>
          </summary>
          <ol className={styles.chapters}>
            {u.chapters.map((c, ci) => (
              <li key={`${ci}-${c.name}`} className={styles.chapter}>
                <span className={styles.chapterLine}>
                  <span>{c.name}</span>
                  <span className={styles.meta}>{c.periods ? plural(c.periods, 'period') : 'No periods'}</span>
                </span>
                {c.topics.length > 0 && (
                  <ul className={styles.topics}>
                    {c.topics.map((t, ti) => (
                      <li key={`${ti}-${t.name}`}>{t.name}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}
