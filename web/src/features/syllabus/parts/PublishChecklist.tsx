import { CheckCircle2, ListChecks } from 'lucide-react';
import type { PublishProblemDto } from '@/api/dto/syllabus';
import { Alert, Card } from '@/components/ui';
import type { ETree } from '../tree';
import { plural } from '../syllabusUi';
import styles from '../syllabusTree.module.css';

const SHOWN = 10;

interface Props {
  problems: PublishProblemDto[];
  /** Unsaved changes make the list below out of date. */
  dirty: boolean;
  tree: ETree;
  onReveal: (chapterKey: string) => void;
}

/** Flow 14c-1, screen c2: what stops the Draft from being published, with links to the chapters to fix. */
export function PublishChecklist({ problems, dirty, tree, onReveal }: Props) {
  const names = new Map(tree.flatMap((u) => u.chapters.map((c) => [c.key, c.name.trim() || 'Chapter with no name'] as const)));
  return (
    <Card title="Publish checklist" actions={<ListChecks size={20} aria-hidden="true" />}>
      <div className={styles.stack}>
        {dirty && <Alert tone="warning">Save your changes first. This list shows the saved Draft.</Alert>}
        {problems.length === 0 ? (
          <p className={styles.checkLine}>
            <CheckCircle2 size={18} aria-hidden="true" />
            Ready to publish.
          </p>
        ) : (
          <ul className={styles.checklist}>
            {problems.map((p) => (
              <li key={`${p.code}-${p.message}`} className={styles.checkLine}>
                <span>{p.message}</span>
                {p.chapterIds.slice(0, SHOWN).map((id) => (
                  <button key={id} type="button" className={styles.linkButton} onClick={() => onReveal(id)}>
                    {names.get(id) ?? 'Open chapter'}
                  </button>
                ))}
                {p.chapterIds.length > SHOWN && <span className={styles.small}>{`and ${plural(p.chapterIds.length - SHOWN, 'more chapter')}`}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
