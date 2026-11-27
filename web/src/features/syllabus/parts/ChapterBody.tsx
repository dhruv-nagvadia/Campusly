import { Archive, ArrowDown, ArrowUp, Plus, Trash2, Undo2 } from 'lucide-react';
import type { SyllabusLimitsDto } from '@/api/dto/syllabus';
import { Badge, Button, Checkbox, IconButton, TextArea, TextField } from '@/components/ui';
import { canMoveShown, emptyOutcome, emptyTopic, isActive, moveShown, type EChapter, type EOutcome, type ETopic } from '../tree';
import styles from '../syllabusTree.module.css';

interface Props {
  chapter: EChapter;
  /** The chapter as it was saved, to know which Dropped marks are only waiting for Save. */
  baseChapter: EChapter | undefined;
  editable: boolean;
  /** A Draft removes nodes; a Published syllabus drops them (and keeps them in the history). */
  draft: boolean;
  errors: Record<string, string>;
  limits: SyllabusLimitsDto;
  onChange: (fn: (c: EChapter) => EChapter) => void;
}

const TOPICS_NOTE = "A chapter with no topic counts as one topic with the chapter's own name.";

/** Flow 14c-1, screen c2: the topics and the learning outcomes of one chapter (read only, or editable). */
export function ChapterBody({ chapter, baseChapter, editable, draft, errors, limits, onChange }: Props) {
  const name = chapter.name.trim() || 'this chapter';
  const active = chapter.topics.filter(isActive);
  const topicLimit = active.length >= limits.topicsPerChapter;
  const outcomeLimit = chapter.outcomes.length >= limits.outcomesPerChapter;

  const setTopic = (key: string, patch: Partial<ETopic>) => onChange((c) => ({ ...c, topics: c.topics.map((t) => (t.key === key ? { ...t, ...patch } : t)) }));
  const removeTopic = (t: ETopic) => {
    if (draft || !t.id) onChange((c) => ({ ...c, topics: c.topics.filter((x) => x.key !== t.key), outcomes: c.outcomes.map((o) => ({ ...o, topicKeys: o.topicKeys.filter((k) => k !== t.key) })) }));
    else setTopic(t.key, { status: 'dropped' });
  };
  const setOutcome = (key: string, patch: Partial<EOutcome>) => onChange((c) => ({ ...c, outcomes: c.outcomes.map((o) => (o.key === key ? { ...o, ...patch } : o)) }));

  return (
    <div className={styles.chapterBody}>
      <section className={styles.section} aria-label={`Topics of ${name}`}>
        <h4 className={styles.sectionTitle}>{`Topics (${active.length})`}</h4>
        {chapter.topics.length === 0 && <p className={styles.small}>{editable ? TOPICS_NOTE : `No topics. ${TOPICS_NOTE}`}</p>}
        <ul className={styles.list}>
          {chapter.topics.map((t) => {
            const number = active.indexOf(t) + 1;
            if (!isActive(t)) {
              const pending = baseChapter?.topics.find((b) => b.id === t.id)?.status === 'active';
              return (
                <li key={t.key} className={styles.topicRow}>
                  <span className={styles.topicRead}>
                    <span className={styles.dropped}>{t.name}</span>
                    <Badge tone="neutral">Dropped</Badge>
                  </span>
                  {editable && pending && (
                    <Button size="sm" variant="ghost" iconLeft={<Undo2 size={16} aria-hidden="true" />} onClick={() => setTopic(t.key, { status: 'active' })} aria-label={`Undo dropping ${t.name}`}>
                      Undo
                    </Button>
                  )}
                </li>
              );
            }
            if (!editable) {
              return (
                <li key={t.key} className={styles.topicRead}>
                  {t.name}
                </li>
              );
            }
            const up = canMoveShown(chapter.topics, t.key, -1, isActive, draft);
            const down = canMoveShown(chapter.topics, t.key, 1, isActive, draft);
            return (
              <li key={t.key} className={styles.topicRow}>
                <TextField
                  label={`Topic ${number} of ${name}`}
                  hideLabel
                  value={t.name}
                  onChange={(e) => setTopic(t.key, { name: e.target.value })}
                  error={errors[`${t.key}.name`]}
                  placeholder="Topic name"
                  autoComplete="off"
                />
                <span className={styles.rowActions}>
                  {!t.id && <Badge tone="info">New</Badge>}
                  <IconButton label={`Move ${t.name || 'topic'} up`} icon={<ArrowUp size={18} />} size="sm" disabled={!up} onClick={() => onChange((c) => ({ ...c, topics: moveShown(c.topics, t.key, -1, isActive) }))} />
                  <IconButton label={`Move ${t.name || 'topic'} down`} icon={<ArrowDown size={18} />} size="sm" disabled={!down} onClick={() => onChange((c) => ({ ...c, topics: moveShown(c.topics, t.key, 1, isActive) }))} />
                  <IconButton label={`${draft || !t.id ? 'Remove' : 'Drop'} ${t.name || 'topic'}`} icon={draft || !t.id ? <Trash2 size={18} /> : <Archive size={18} />} size="sm" onClick={() => removeTopic(t)} />
                </span>
              </li>
            );
          })}
        </ul>
        {editable && (
          <>
            <Button className={styles.addButton} size="sm" variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={topicLimit} onClick={() => onChange((c) => ({ ...c, topics: [...c.topics, emptyTopic()] }))}>
              Add topic
            </Button>
            {topicLimit && <p className={styles.small}>{`A chapter can have up to ${limits.topicsPerChapter} topics.`}</p>}
          </>
        )}
      </section>

      <section className={styles.section} aria-label={`Learning outcomes of ${name}`}>
        <h4 className={styles.sectionTitle}>{`Learning outcomes (${chapter.outcomes.length})`}</h4>
        {chapter.outcomes.length === 0 && <p className={styles.small}>No learning outcomes yet.</p>}
        <ul className={styles.list}>
          {chapter.outcomes.map((o, i) => (
            <li key={o.key} className={editable ? styles.outcome : styles.outcomeRead}>
              {editable ? (
                <>
                  <div className={styles.outcomeFields}>
                    <TextField label={`Outcome ${i + 1} code`} value={o.code} onChange={(e) => setOutcome(o.key, { code: e.target.value })} error={errors[`${o.key}.code`]} helper="Optional. Blank gets LO-1, LO-2 ..." autoComplete="off" />
                    <TextArea
                      label={`Outcome ${i + 1}`}
                      rows={2}
                      value={o.text}
                      onChange={(e) => setOutcome(o.key, { text: e.target.value })}
                      error={errors[`${o.key}.text`]}
                      helper={`${o.text.trim().length} of ${limits.outcomeTextMax} characters`}
                    />
                  </div>
                  {active.length > 0 && (
                    <fieldset className={styles.links} aria-describedby={errors[`${o.key}.topicIds`] ? `${o.key}-links` : undefined}>
                      <legend className={styles.linksLegend}>Linked topics</legend>
                      {active.map((t) => (
                        <Checkbox
                          key={t.key}
                          label={t.name.trim() || 'New topic'}
                          checked={o.topicKeys.includes(t.key)}
                          onChange={(e) => setOutcome(o.key, { topicKeys: e.target.checked ? [...o.topicKeys, t.key] : o.topicKeys.filter((k) => k !== t.key) })}
                        />
                      ))}
                      {errors[`${o.key}.topicIds`] && (
                        <p id={`${o.key}-links`} role="alert" className={styles.small}>
                          {errors[`${o.key}.topicIds`]}
                        </p>
                      )}
                    </fieldset>
                  )}
                  <span className={styles.rowActions}>
                    {!o.id && <Badge tone="info">New</Badge>}
                    <Button size="sm" variant="ghost" iconLeft={<Trash2 size={16} aria-hidden="true" />} onClick={() => onChange((c) => ({ ...c, outcomes: c.outcomes.filter((x) => x.key !== o.key) }))} aria-label={`Remove outcome ${i + 1}`}>
                      Remove outcome
                    </Button>
                  </span>
                </>
              ) : (
                <>
                  <span>
                    <span className={styles.outcomeCode}>{o.code || `LO-${i + 1}`}</span>
                    {': '}
                    {o.text}
                  </span>
                  {o.topicKeys.length > 0 && <span className={styles.small}>{`Topics: ${o.topicKeys.map((k) => chapter.topics.find((t) => t.key === k)?.name).filter(Boolean).join(', ')}`}</span>}
                </>
              )}
            </li>
          ))}
        </ul>
        {editable && (
          <>
            <Button className={styles.addButton} size="sm" variant="secondary" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={outcomeLimit} onClick={() => onChange((c) => ({ ...c, outcomes: [...c.outcomes, emptyOutcome()] }))}>
              Add outcome
            </Button>
            {outcomeLimit && <p className={styles.small}>{`A chapter can have up to ${limits.outcomesPerChapter} learning outcomes.`}</p>}
          </>
        )}
      </section>
    </div>
  );
}
