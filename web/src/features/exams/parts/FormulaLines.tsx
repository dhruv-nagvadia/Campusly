import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormulaSourceChoiceDto } from '@/api/dto/exams';
import { Button, IconButton, TextField } from '@/components/ui';
import { decimalOnly, digitsOnly } from '../examsUi';
import { sourceKey, type LineDraft } from './formulaDraft';
import styles from '../formula.module.css';
import page from '../exams.module.css';

interface Props {
  lines: LineDraft[];
  errors: Record<string, string>;
  choices: FormulaSourceChoiceDto[];
  linesMax: number;
  disabled: boolean;
  onChange: (lines: LineDraft[]) => void;
  onAdd: (choice: FormulaSourceChoiceDto) => void;
}

/** a5: the lines of a formula (source, out of, contributes, best of, remove) and the "Add line" menu. */
export function FormulaLines({ lines, errors, choices, linesMax, disabled, onChange, onAdd }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const usedKeys = new Set(lines.map((l) => sourceKey(l.source)));
  const atLimit = lines.length >= linesMax;
  const set = (i: number, patch: Partial<LineDraft>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  useEffect(() => {
    if (!menuOpen) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuRef.current?.querySelector<HTMLElement>('button')?.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [menuOpen]);

  return (
    <div className={page.stack}>
      {lines.length === 0 ? (
        <p className={page.muted}>No lines yet. Add a line for each exam that counts in the term.</p>
      ) : (
        <ol className={styles.lines} aria-label="Formula lines">
          {lines.map((l, i) => (
            <li key={l.id} className={styles.line}>
              <div className={styles.source}>
                <span className={styles.sourceName}>{l.sourceText}</span>
                {l.problem && <span className={page.danger}>{l.problem}</span>}
              </div>
              <span className={page.small}>{l.maxText}</span>
              <TextField
                label="Contributes"
                aria-label={`Contributes, ${l.sourceText}`}
                inputMode="decimal"
                autoComplete="off"
                value={l.contributes}
                disabled={disabled}
                onChange={(e) => set(i, { contributes: decimalOnly(e.target.value) })}
                error={errors[`lines.${i}.contributes`]}
              />
              {l.source.kind === 'type_set' ? (
                <TextField
                  label="Best of"
                  aria-label={`Best of, ${l.sourceText}`}
                  inputMode="numeric"
                  autoComplete="off"
                  value={l.bestOf}
                  disabled={disabled}
                  onChange={(e) => set(i, { bestOf: digitsOnly(e.target.value) })}
                  error={errors[`lines.${i}.bestOf`]}
                  helper={`of ${l.testCount ?? 0} tests. Empty counts every test (their average).`}
                />
              ) : (
                <span className={page.small}>Not a set of exams</span>
              )}
              <IconButton label={`Remove line ${l.sourceText}`} icon={<Trash2 size={18} />} disabled={disabled} onClick={() => onChange(lines.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ol>
      )}
      <div ref={menuRef} className={styles.menu}>
        <Button variant="secondary" size="sm" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={disabled || atLimit} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
          Add line
        </Button>
        {atLimit && <p className={page.small}>{`At most ${linesMax} lines.`}</p>}
        {menuOpen && (
          <ul className={styles.menuList} role="menu" aria-label="Add a line">
            {choices.length === 0 && <li className={page.small}>There is nothing to add yet.</li>}
            {choices.map((c) => {
              const used = c.used || usedKeys.has(sourceKey(c.source));
              return (
                <li key={sourceKey(c.source)} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    className={styles.menuItem}
                    disabled={used}
                    onClick={() => {
                      onAdd(c);
                      setMenuOpen(false);
                    }}
                  >
                    <span>{c.text}</span>
                    {used && <span className={page.small}>Already in the formula</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
