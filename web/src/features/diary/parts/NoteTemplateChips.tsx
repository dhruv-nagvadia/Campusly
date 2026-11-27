import type { NoteTemplateDto } from '@/api/dto/diaryNotes';
import { LANG_ATTR, LANGUAGE_LABEL } from './noteHelpers';
import styles from './note.module.css';

interface Props {
  templates: NoteTemplateDto[];
  onPick: (template: NoteTemplateDto) => void;
  disabled?: boolean;
}

/** Template chips of the chosen category: a tap puts the text in the box (the teacher may edit it). */
export function NoteTemplateChips({ templates, onPick, disabled }: Props) {
  if (templates.length === 0)
    return (
      <p className={styles.small}>
        There are no templates for this category yet. Write the note in your own words.
      </p>
    );
  return (
    <ul className={styles.templates} aria-label="Templates">
      {templates.map((t) => (
        <li key={t.id}>
          <button
            type="button"
            className={styles.templateChip}
            disabled={disabled}
            onClick={() => onPick(t)}
            lang={LANG_ATTR[t.language]}
          >
            {t.language !== 'en' && (
              <span className={styles.small}>{LANGUAGE_LABEL[t.language]}</span>
            )}
            <span>{t.text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
