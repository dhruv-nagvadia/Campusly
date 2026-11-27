import { Archive, ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SyllabusLimitsDto, TermChoiceDto } from '@/api/dto/syllabus';
import { Badge, Button, IconButton, Modal, Select, TextField } from '@/components/ui';
import { canMoveShown, chapterHasProblem, emptyChapter, emptyUnit, isActive, mapChapter, mapUnit, moveShown, periodsOf, type EChapter, type ETree, type EUnit } from '../tree';
import { plural } from '../syllabusUi';
import { ChapterBody } from './ChapterBody';
import styles from '../syllabusTree.module.css';

interface Props {
  tree: ETree;
  /** The tree as saved: tells which Dropped marks still wait for Save. */
  base: ETree;
  onChange: (next: ETree) => void;
  editable: boolean;
  /** A Draft removes nodes; a Published syllabus drops them. */
  draft: boolean;
  errors: Record<string, string>;
  terms: TermChoiceDto[];
  limits: SyllabusLimitsDto;
  /** Opens and scrolls to a chapter (the Publish checklist links). `n` makes the same chapter work twice. */
  reveal: { key: string; n: number } | null;
  expandAll: { open: boolean; n: number };
}

interface Removal {
  title: string;
  body: string;
  run: () => void;
}

const onPhone = (): boolean => typeof window !== 'undefined' && !window.matchMedia('(min-width: 640px)').matches;

/** Flow 14c-1, screen c2: units and chapters as folds. Topics and outcomes sit in the chapter body (ChapterBody). */
export function SyllabusTree({ tree, base, onChange, editable, draft, errors, terms, limits, reveal, expandAll }: Props) {
  // A phone starts with every unit but the first folded; wider screens start open. New units are always open.
  const [folded, setFolded] = useState<Set<string>>(() => new Set(onPhone() ? tree.slice(1).map((u) => u.key) : []));
  const [openChapters, setOpenChapters] = useState<Set<string>>(new Set());
  const [removal, setRemoval] = useState<Removal | null>(null);

  useEffect(() => {
    if (expandAll.n === 0) return;
    setFolded(expandAll.open ? new Set() : new Set(tree.map((u) => u.key)));
    if (!expandAll.open) setOpenChapters(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when the buttons are pressed
  }, [expandAll.n]);

  useEffect(() => {
    if (!reveal) return;
    const unit = tree.find((u) => u.chapters.some((c) => c.key === reveal.key));
    if (unit) setFolded((f) => new Set([...f].filter((k) => k !== unit.key)));
    setOpenChapters((o) => new Set(o).add(reveal.key));
    const t = setTimeout(() => document.getElementById(`chapter-${reveal.key}`)?.scrollIntoView({ block: 'center' }), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when a link is pressed
  }, [reveal?.n]);

  const toggleSet = (set: Set<string>, key: string): Set<string> => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  };

  const totalChapters = tree.reduce((n, u) => n + u.chapters.filter(isActive).length, 0);
  const numbers = new Map<string, number>();
  let running = 0;
  for (const u of tree) for (const c of u.chapters.filter(isActive)) numbers.set(c.key, (running += 1));

  const addUnit = () => onChange([...tree, emptyUnit()]);
  const addChapter = (unit: EUnit) => {
    const c = emptyChapter();
    onChange(mapUnit(tree, unit.key, (u) => ({ ...u, chapters: [...u.chapters, c] })));
    setFolded((f) => new Set([...f].filter((k) => k !== unit.key)));
    setOpenChapters((o) => new Set(o).add(c.key));
  };

  const removeUnit = (u: EUnit) => {
    const run = () => onChange(tree.filter((x) => x.key !== u.key));
    if (u.chapters.length === 0) return run();
    setRemoval({ title: `Remove the unit ${u.name.trim() || 'with no name'}?`, body: `Its ${plural(u.chapters.length, 'chapter')} and their topics and outcomes are removed from this ${draft ? 'Draft' : 'batch'}.`, run });
  };
  const removeChapter = (u: EUnit, c: EChapter) => {
    const run = () => (draft || !c.id ? onChange(mapUnit(tree, u.key, (x) => ({ ...x, chapters: x.chapters.filter((y) => y.key !== c.key) }))) : onChange(mapChapter(tree, c.key, (x) => ({ ...x, status: 'dropped' }))));
    if (!draft && c.id) return run();
    if (c.topics.length === 0 && c.outcomes.length === 0) return run();
    setRemoval({ title: `Remove the chapter ${c.name.trim() || 'with no name'}?`, body: `Its ${plural(c.topics.length, 'topic')} and ${plural(c.outcomes.length, 'outcome')} are removed from this ${draft ? 'Draft' : 'batch'}.`, run });
  };

  const unitProblem = (u: EUnit): boolean => !!errors[`${u.key}.name`] || !!errors[`${u.key}.termId`] || u.chapters.some((c) => chapterHasProblem(c, errors));

  if (tree.length === 0) {
    return (
      <div className={styles.stack}>
        <p className={styles.muted}>This syllabus has no unit yet. Add the first unit, then its chapters.</p>
        {editable && (
          <Button className={styles.addButton} variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} onClick={addUnit}>
            Add the first unit
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className={styles.stack}>
      <ul className={styles.units}>
        {tree.map((u, ui) => {
          const open = !folded.has(u.key) || unitProblem(u);
          const activeChapters = u.chapters.filter(isActive);
          const bodyId = `unit-body-${u.key}`;
          const savedUnit = !!u.id;
          const upUnit = canMoveShown(tree, u.key, -1, () => true, draft);
          const downUnit = canMoveShown(tree, u.key, 1, () => true, draft);
          return (
            <li key={u.key} className={styles.unit}>
              <div className={styles.unitHead}>
                <div className={styles.unitTitle}>
                  <button type="button" className={styles.foldButton} aria-expanded={open} aria-controls={bodyId} onClick={() => setFolded((f) => toggleSet(f, u.key))}>
                    {open ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                    <span>{`Unit ${ui + 1}`}</span>
                    <span className={styles.chapterMeta}>{plural(activeChapters.length, 'chapter')}</span>
                  </button>
                  {!editable && <h3 className={styles.unitName}>{u.name}</h3>}
                  {editable && !u.id && <Badge tone="info">New</Badge>}
                </div>
                {editable ? (
                  <div className={styles.unitFields}>
                    <TextField label={`Unit ${ui + 1} name`} value={u.name} onChange={(e) => onChange(mapUnit(tree, u.key, (x) => ({ ...x, name: e.target.value })))} error={errors[`${u.key}.name`]} autoComplete="off" />
                    {terms.length > 0 && (
                      <Select
                        label={`Unit ${ui + 1} term`}
                        value={u.termId}
                        onChange={(e) => onChange(mapUnit(tree, u.key, (x) => ({ ...x, termId: e.target.value })))}
                        disabled={!draft && savedUnit}
                        helper={!draft && savedUnit ? 'The term of a published unit cannot be changed.' : undefined}
                        error={errors[`${u.key}.termId`]}
                        options={[{ value: '', label: 'No term' }, ...terms.map((t) => ({ value: t.id, label: t.name }))]}
                      />
                    )}
                  </div>
                ) : (
                  <span className={styles.chapterMeta}>{terms.find((t) => t.id === u.termId)?.name ?? ''}</span>
                )}
                {editable && (
                  <span className={styles.rowActions}>
                    <IconButton label={`Move unit ${ui + 1} up`} icon={<ArrowUp size={18} />} size="sm" disabled={!upUnit} onClick={() => onChange(moveShown(tree, u.key, -1))} />
                    <IconButton label={`Move unit ${ui + 1} down`} icon={<ArrowDown size={18} />} size="sm" disabled={!downUnit} onClick={() => onChange(moveShown(tree, u.key, 1))} />
                    {(draft || !savedUnit) && <IconButton label={`Remove unit ${ui + 1}`} icon={<Trash2 size={18} />} size="sm" onClick={() => removeUnit(u)} />}
                  </span>
                )}
              </div>

              {open && (
                <div className={styles.unitBody} id={bodyId}>
                  {activeChapters.length === 0 && <p className={styles.small}>This unit has no chapter yet.</p>}
                  <ol className={styles.chapters} aria-label={`Chapters of unit ${ui + 1}`}>
                    {activeChapters.map((c, ci) => {
                      const no = numbers.get(c.key) ?? 0;
                      const cOpen = openChapters.has(c.key) || chapterHasProblem(c, errors);
                      const bodyKey = `chapter-body-${c.key}`;
                      const was = base.flatMap((b) => b.chapters).find((x) => x.id === c.id);
                      const up = canMoveShown(u.chapters, c.key, -1, isActive, draft);
                      const down = canMoveShown(u.chapters, c.key, 1, isActive, draft);
                      const periods = periodsOf(c.periods);
                      return (
                        <li key={c.key} id={`chapter-${c.key}`} className={styles.chapter}>
                          <div className={editable ? styles.chapterHead : `${styles.chapterHead} ${styles.chapterHeadRead}`}>
                            {editable ? (
                              <TextField
                                label={`Chapter ${no} name`}
                                hideLabel
                                value={c.name}
                                placeholder={`Unit ${ui + 1}, chapter ${ci + 1} name`}
                                onChange={(e) => onChange(mapChapter(tree, c.key, (x) => ({ ...x, name: e.target.value })))}
                                error={errors[`${c.key}.name`]}
                                autoComplete="off"
                              />
                            ) : (
                              <span className={styles.chapterLabel}>
                                <span className={styles.chapterNo}>{`Chapter ${no}`}</span>
                                <span className={styles.chapterNameRead}>{c.name}</span>
                              </span>
                            )}
                            {editable ? (
                              <TextField
                                label={`Chapter ${no} planned periods`}
                                hideLabel
                                inputMode="numeric"
                                placeholder="Periods"
                                value={c.periods}
                                onChange={(e) => onChange(mapChapter(tree, c.key, (x) => ({ ...x, periods: e.target.value.replace(/[^\d]/g, '') })))}
                                error={errors[`${c.key}.periods`]}
                                autoComplete="off"
                              />
                            ) : (
                              <span className={styles.chapterMeta}>{periods === null ? 'No periods' : plural(periods, 'period')}</span>
                            )}
                            <span className={styles.rowActions}>
                              {editable && !c.id && <Badge tone="info">New</Badge>}
                              {editable && (
                                <>
                                  <IconButton label={`Move chapter ${no} up`} icon={<ArrowUp size={18} />} size="sm" disabled={!up} onClick={() => onChange(mapUnit(tree, u.key, (x) => ({ ...x, chapters: moveShown(x.chapters, c.key, -1, isActive) })))} />
                                  <IconButton label={`Move chapter ${no} down`} icon={<ArrowDown size={18} />} size="sm" disabled={!down} onClick={() => onChange(mapUnit(tree, u.key, (x) => ({ ...x, chapters: moveShown(x.chapters, c.key, 1, isActive) })))} />
                                  <IconButton
                                    label={`${draft || !c.id ? 'Remove' : 'Drop'} chapter ${no}`}
                                    icon={draft || !c.id ? <Trash2 size={18} /> : <Archive size={18} />}
                                    size="sm"
                                    onClick={() => removeChapter(u, c)}
                                  />
                                </>
                              )}
                              <button type="button" className={styles.foldButton} aria-expanded={cOpen} aria-controls={bodyKey} aria-label={`Topics and outcomes of chapter ${no}`} onClick={() => setOpenChapters((o) => toggleSet(o, c.key))}>
                                {cOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                                <span className={styles.chapterMeta}>{`${plural(c.topics.filter(isActive).length, 'topic')}, ${plural(c.outcomes.length, 'outcome')}`}</span>
                              </button>
                            </span>
                          </div>
                          {cOpen && (
                            <div id={bodyKey}>
                              <ChapterBody chapter={c} baseChapter={was} editable={editable} draft={draft} errors={errors} limits={limits} onChange={(fn) => onChange(mapChapter(tree, c.key, fn))} />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                  {editable && (
                    <>
                      <Button
                        className={styles.addButton}
                        size="sm"
                        variant="secondary"
                        iconLeft={<Plus size={16} aria-hidden="true" />}
                        disabled={totalChapters >= limits.chapters || (!draft && !savedUnit)}
                        onClick={() => addChapter(u)}
                      >
                        Add chapter
                      </Button>
                      {!draft && !savedUnit && <p className={styles.small}>Save the new unit first, then add its chapters.</p>}
                      {totalChapters >= limits.chapters && <p className={styles.small}>{`A syllabus can have up to ${limits.chapters} chapters.`}</p>}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {editable && (
        <>
          <Button className={styles.addButton} variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={tree.length >= limits.units} onClick={addUnit}>
            Add unit
          </Button>
          <p className={styles.small}>{`${plural(tree.length, 'unit')} of ${limits.units}, ${plural(totalChapters, 'chapter')} of ${limits.chapters}.`}</p>
        </>
      )}

      <Modal
        open={removal !== null}
        onClose={() => setRemoval(null)}
        title={removal?.title ?? ''}
        description={removal?.body}
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setRemoval(null)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                removal?.run();
                setRemoval(null);
              }}
            >
              Remove
            </Button>
          </div>
        }
      />
    </div>
  );
}

/** The chapters of a Published syllabus that are Dropped (saved as dropped, or dropped in this batch and not saved yet). */
export function DroppedChapters({ tree, base, editable, onUndo }: { tree: ETree; base: ETree; editable: boolean; onUndo: (chapterKey: string) => void }) {
  const items = tree.flatMap((u) => u.chapters.filter((c) => !isActive(c)).map((c) => ({ unit: u, chapter: c })));
  if (items.length === 0) return null;
  const savedChapters = base.flatMap((u) => u.chapters);
  return (
    <section className={styles.section} aria-label="Dropped chapters">
      <h3 className={styles.sectionTitle}>Dropped chapters</h3>
      <ul className={styles.droppedList}>
        {items.map(({ unit, chapter: c }) => {
          const was = savedChapters.find((x) => x.id === c.id);
          const pending = was?.status === 'active';
          return (
            <li key={c.key} className={styles.droppedItem}>
              <span className={styles.droppedText}>
                <span className={styles.dropped}>{c.name}</span>
                <span className={styles.small}>
                  {`${unit.name}. `}
                  {pending ? 'Will be dropped when you save.' : (c.dropReason ?? 'Dropped.')}
                </span>
                {was && pending && was.divisionsWithProgress > 0 && <span className={styles.small}>{`${plural(was.divisionsWithProgress, 'division has', 'divisions have')} completed this chapter. It will be marked Dropped and kept in the history.`}</span>}
              </span>
              {editable && pending && (
                <Button size="sm" variant="ghost" iconLeft={<Undo2 size={16} aria-hidden="true" />} onClick={() => onUndo(c.key)} aria-label={`Undo dropping ${c.name}`}>
                  Undo
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
