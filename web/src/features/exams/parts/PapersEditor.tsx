import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { ExamClassPapersDto, ExamLimitsDto, ExamPaperRowDto } from '@/api/dto/exams';
import { Badge, Button, EmptyState, IconButton, Select, Switch, TextField } from '@/components/ui';
import { COMPONENT_ENTERED_BY, COMPONENT_ENTERED_BY_LABELS, COMPONENT_NAME_SUGGESTIONS, IMPLICIT_COMPONENT_NAME, type ComponentEnteredBy } from '@/domain/exams';
import { cn } from '@/lib/cn';
import { digitsOnly, plural } from '../examsUi';
import { paperOfRow, sumOf, type PaperDraft, type PaperProblems } from './examDraft';
import styles from '../examSetup.module.css';
import page from '../exams.module.css';

interface Props {
  classPapers: ExamClassPapersDto[];
  /** The rows the person changed, by row key. Every other row shows what the server sent. */
  drafts: Record<string, PaperDraft>;
  defaultMax: number;
  limits: ExamLimitsDto;
  disabled: boolean;
  /** Why the boxes are disabled, shown under the class heading. */
  reason: string | null;
  problems: Record<string, PaperProblems>;
  onChange: (key: string, draft: PaperDraft) => void;
}

const wideNow = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;

/** a2: the papers of the exam, a block per class, a row per subject, with the components editor and the live sum. */
export function PapersEditor({ classPapers, drafts, defaultMax, limits, disabled, reason, problems, onChange }: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const startOpen = wideNow() || classPapers.length === 1;
  const draftOf = (r: ExamPaperRowDto): PaperDraft => drafts[r.key] ?? paperOfRow(r);

  if (classPapers.length === 0) return <EmptyState title="This exam has no classes yet.">Choose at least one class in the exam card and save it.</EmptyState>;

  return (
    <div className={styles.papers}>
      <datalist id="component-suggestions">
        {COMPONENT_NAME_SUGGESTIONS.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {classPapers.map((cp) => {
        const isOpen = open[cp.classId] ?? startOpen;
        const included = cp.rows.filter((r) => draftOf(r).include).length;
        const left = cp.rows.length - included;
        const bodyId = `papers-${cp.classId}`;
        const classDisabled = disabled || !cp.inScope;
        return (
          <section key={cp.classId} className={styles.classBlock} aria-label={cp.classLabel}>
            <h3 className="sr-only">{cp.classLabel}</h3>
            <button type="button" className={styles.classHead} aria-expanded={isOpen} aria-controls={bodyId} onClick={() => setOpen((o) => ({ ...o, [cp.classId]: !isOpen }))}>
              <span>
                {cp.classLabel} <span className={styles.classSummary}>{`${plural(included, 'paper')}${left > 0 ? `, ${left} left out` : ''}`}</span>
              </span>
              {isOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
            </button>
            {isOpen && (
              <ul id={bodyId} className={styles.classBody}>
                {!cp.inScope && <li className={page.small}>This class is outside your section.</li>}
                {cp.inScope && reason && disabled && <li className={page.small}>{reason}</li>}
                {cp.rows.length === 0 && <li className={page.muted}>This class has no subject that is examined with marks.</li>}
                {cp.rows.map((r) => (
                  <PaperRow key={r.key} row={r} draft={draftOf(r)} defaultMax={defaultMax} limits={limits} disabled={classDisabled} problems={problems[r.key]} onChange={(d) => onChange(r.key, d)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

function PaperRow({ row, draft, defaultMax, limits, disabled, problems, onChange }: { row: ExamPaperRowDto; draft: PaperDraft; defaultMax: number; limits: ExamLimitsDto; disabled: boolean; problems?: PaperProblems; onChange: (d: PaperDraft) => void }) {
  const gradeOnly = row.kind === 'grade_only';
  const subjectLabel = `${row.subjectName}${row.streamName ? ` (${row.streamName})` : ''}`;
  const set = (patch: Partial<PaperDraft>) => onChange({ ...draft, ...patch });
  const sum = sumOf(draft);
  const maxNum = /^\d+$/.test(draft.max.trim()) ? Number(draft.max.trim()) : Number.NaN;
  const setComp = (i: number, patch: Partial<PaperDraft['components'][number]>) => set({ components: draft.components.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const atLimit = draft.components.length >= limits.componentsPerPaperMax;
  const bad = !!problems?.sum || (draft.components.length > 0 && Number.isInteger(maxNum) && sum !== maxNum);

  return (
    <li className={cn(styles.paper, !draft.include && styles.paperOff)}>
      <div className={styles.paperTop}>
        <div className={styles.subject}>
          <span className={styles.subjectName}>{subjectLabel}</span>
          <span className={page.small}>{row.teacherText}</span>
          {row.note && !draft.include && <span className={page.small}>{row.note}</span>}
        </div>
        {draft.include ? (
          <>
            <div className={styles.paperSwitches}>
              {gradeOnly ? (
                <Switch label={<>Also give marks<span className="sr-only">{`, ${subjectLabel}`}</span></>} checked={draft.alsoMarks} disabled={disabled} onChange={(e) => set({ alsoMarks: e.target.checked, include: e.target.checked })} />
              ) : (
                <Switch label={<>In this exam<span className="sr-only">{`, ${subjectLabel}`}</span></>} checked disabled={disabled} onChange={() => set({ include: false })} />
              )}
            </div>
            <TextField
              label="Maximum"
              aria-label={`Maximum, ${subjectLabel}`}
              inputMode="numeric"
              autoComplete="off"
              value={draft.max}
              disabled={disabled}
              onChange={(e) => set({ max: digitsOnly(e.target.value) })}
              error={problems?.max ?? problems?.sum}
            />
            <div className={styles.paperSwitches}>
              <Switch label={<>Counts in term<span className="sr-only">{`, ${subjectLabel}`}</span></>} checked={draft.countsInTerm} disabled={disabled} onChange={(e) => set({ countsInTerm: e.target.checked })} helper={draft.countsInTerm ? undefined : 'Examined, but left out of the term total.'} />
            </div>
          </>
        ) : gradeOnly ? (
          <>
            <Badge tone="neutral">{row.note ?? 'Graded A to C on the report card'}</Badge>
            <Switch label={<>Also give marks<span className="sr-only">{`, ${subjectLabel}`}</span></>} checked={false} disabled={disabled} onChange={(e) => set({ alsoMarks: e.target.checked, include: e.target.checked, max: draft.max || String(defaultMax) })} />
          </>
        ) : (
          <div>
            <Button size="sm" variant="secondary" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={disabled} onClick={() => set({ include: true, max: String(defaultMax), countsInTerm: true, components: [] })}>
              {`Add ${subjectLabel}`}
            </Button>
          </div>
        )}
      </div>

      {draft.include && (
        <div className={styles.components}>
          {draft.components.length > 0 && (
            <ul className={styles.compList} aria-label={`Components of ${subjectLabel}`}>
              {draft.components.map((c, i) => (
                <li key={i} className={styles.compRow}>
                  <div className={styles.compFields}>
                    <TextField label="Component" aria-label={`Component name ${i + 1}, ${subjectLabel}`} list="component-suggestions" value={c.name} maxLength={limits.componentNameMax} disabled={disabled} onChange={(e) => setComp(i, { name: e.target.value })} error={problems?.names[i]} />
                    <TextField label="Maximum" aria-label={`Component maximum ${i + 1}, ${subjectLabel}`} inputMode="numeric" autoComplete="off" value={c.max} disabled={disabled} onChange={(e) => setComp(i, { max: digitsOnly(e.target.value) })} error={problems?.maxes[i]} />
                    <Select
                      label="Entered by"
                      aria-label={`Entered by, component ${i + 1}, ${subjectLabel}`}
                      value={c.enteredBy}
                      disabled={disabled}
                      onChange={(e) => setComp(i, { enteredBy: e.target.value as ComponentEnteredBy })}
                      options={COMPONENT_ENTERED_BY.map((k) => ({ value: k, label: COMPONENT_ENTERED_BY_LABELS[k] }))}
                    />
                  </div>
                  <IconButton label={`Remove component ${c.name || i + 1} of ${subjectLabel}`} icon={<Trash2 size={18} />} disabled={disabled} onClick={() => set({ components: draft.components.filter((_, j) => j !== i) })} />
                </li>
              ))}
            </ul>
          )}
          <p className={cn(styles.sumLine, bad ? styles.sumBad : draft.components.length > 0 && styles.sumGood)} aria-live="polite">
            {draft.components.length === 0
              ? `One component: ${IMPLICIT_COMPONENT_NAME}.`
              : Number.isInteger(maxNum)
                ? sum === maxNum
                  ? `Components add up to ${sum}.`
                  : `Components add up to ${sum}, paper is ${maxNum}. ${sum > maxNum ? `${sum - maxNum} over` : `${maxNum - sum} short`}.`
                : `Components add up to ${sum}.`}
          </p>
          <div>
            <Button size="sm" variant="ghost" iconLeft={<Plus size={14} aria-hidden="true" />} disabled={disabled || atLimit} onClick={() => set({ components: [...draft.components, { name: '', max: '', enteredBy: 'whole' }] })}>
              Add component
            </Button>
            {atLimit && <p className={page.small}>{`At most ${limits.componentsPerPaperMax} components in a paper.`}</p>}
          </div>
        </div>
      )}
    </li>
  );
}
