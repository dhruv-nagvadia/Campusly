import { Plus, X } from 'lucide-react';
import type { CircularKind } from '@/api/dto/communication';
import { CONSENT_OPTIONS, FORM_LIMITS, type FormKind } from '@/api/dto/communicationForms';
import { Badge, Button, Card, IconButton, Radio, RadioGroup, TextField } from '@/components/ui';
import { checkCloseOn, checkOptions, FORM_MSG } from '@/domain/communicationForms';
import styles from '../circularCompose.module.css';
import own from '../formFields.module.css';
import { KIND_LABEL } from './CircularUi';
import { dateText, todayYmd } from './formText';

const KIND_HELP: Record<CircularKind, string> = {
  circular: 'A message to read.',
  poll: 'Each family picks one option.',
  consent: 'Each child gets its own answer: consent or no consent.',
};

interface KindProps {
  /** The kinds the server allows this person to send. Only one kind: nothing is drawn. */
  kinds: CircularKind[];
  kind: CircularKind;
  onKind: (k: CircularKind) => void;
  /** Edit mode: the kind is shown but cannot change. */
  locked?: boolean;
  error?: string | undefined;
}

/** The first field of the composer: Circular, Poll or Consent form. */
export function KindChoice({ kinds, kind, onKind, locked, error }: KindProps) {
  if (kinds.length <= 1) return null;
  return (
    <RadioGroup legend="Kind" {...(error ? { error } : {})}>
      {kinds.map((k) => (
        <Radio key={k} name="circular-kind" label={KIND_LABEL[k]} helper={KIND_HELP[k]} checked={kind === k} disabled={locked && kind !== k} onChange={() => onKind(k)} />
      ))}
      {locked && <p className={styles.small}>The kind of a returned message cannot be changed.</p>}
    </RadioGroup>
  );
}

interface FieldsProps {
  kind: FormKind;
  /** Poll: the option boxes as typed (blanks allowed while typing). */
  options: string[];
  onOptions: (next: string[]) => void;
  closeOn: string;
  onCloseOn: (v: string) => void;
  errors: Record<string, string>;
}

/** Check the form fields of a poll or consent form; the messages are the exact copy of the contract (20.1). Empty when valid. */
export function checkFormFields(kind: FormKind, options: string[], closeOn: string, today = todayYmd()): Record<string, string> {
  const out: Record<string, string> = {};
  if (kind === 'poll') {
    const { error } = checkOptions(options);
    if (error) out.options = error;
  }
  const close = checkCloseOn(closeOn, today, '0000-01-01', '9999-12-31');
  if (close) out.closeOn = close;
  return out;
}

/** Poll options (2 to 8) or the fixed consent answers, and the closing date. */
export function FormComposerFields({ kind, options, onOptions, closeOn, onCloseOn, errors }: FieldsProps) {
  const set = (i: number, v: string) => onOptions(options.map((o, n) => (n === i ? v : o)));
  const remove = (i: number) => onOptions(options.filter((_, n) => n !== i));
  const full = options.length >= FORM_LIMITS.optionsMax;

  return (
    <>
      {kind === 'poll' ? (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Poll options</legend>
          <p className={styles.small}>{`${FORM_LIMITS.optionsMin} to ${FORM_LIMITS.optionsMax} options, each up to ${FORM_LIMITS.optionMaxChars} characters. Each family picks one.`}</p>
          <ol className={own.optionList} aria-label="Poll options">
            {options.map((o, i) => (
              <li key={i} className={own.optionRow}>
                <TextField label={`Option ${i + 1}`} value={o} onChange={(e) => set(i, e.target.value)} helper={`${o.trim().length} of ${FORM_LIMITS.optionMaxChars}`} autoComplete="off" {...(errors.options && o.trim().length > FORM_LIMITS.optionMaxChars ? { error: FORM_MSG.optionLong } : {})} />
                <IconButton label={`Remove option ${i + 1}`} icon={<X size={18} aria-hidden="true" />} variant="secondary" disabled={options.length <= FORM_LIMITS.optionsMin} title={options.length <= FORM_LIMITS.optionsMin ? 'A poll needs at least two options.' : undefined} onClick={() => remove(i)} />
              </li>
            ))}
          </ol>
          <div>
            <Button variant="secondary" size="sm" iconLeft={<Plus size={16} aria-hidden="true" />} disabled={full} title={full ? `A poll can have at most ${FORM_LIMITS.optionsMax} options.` : undefined} onClick={() => onOptions([...options, ''])}>
              Add an option
            </Button>
          </div>
          {full && <p className={styles.small}>{`A poll can have at most ${FORM_LIMITS.optionsMax} options.`}</p>}
          {errors.options && (
            <p role="alert" className={styles.fieldError}>
              {errors.options}
            </p>
          )}
        </fieldset>
      ) : (
        <fieldset className={styles.group}>
          <legend className={styles.legend}>Answers</legend>
          <ul className={own.fixed} aria-label="Consent answers">
            {CONSENT_OPTIONS.map((o) => (
              <li key={o.value}>{o.label}</li>
            ))}
          </ul>
          <p className={styles.small}>A consent form always has these two answers. Each child is answered on its own.</p>
        </fieldset>
      )}

      <TextField
        label="Closing date"
        required
        type="date"
        value={closeOn}
        min={todayYmd()}
        onChange={(e) => onCloseOn(e.target.value)}
        error={errors.closeOn || undefined}
        helper="Parents can answer until 11:59 pm on this date."
      />
    </>
  );
}

interface PreviewProps {
  kind: FormKind;
  title: string;
  options: string[];
  closeOn: string;
}

/** How parents answer, and the notification text of section 7. */
export function FormPreview({ kind, title, options, closeOn }: PreviewProps) {
  const heading = title.trim() || 'Your title';
  const shown = options.map((o) => o.trim()).filter((o) => o !== '');
  const by = closeOn ? dateText(closeOn) : 'the closing date';
  const note = kind === 'consent' ? `Consent needed: ${heading}. Please answer in the app by ${by}.` : `Your answer is needed: ${heading}.`;
  return (
    <Card title="How parents answer" actions={<Badge tone="info">{kind === 'poll' ? 'Poll' : 'Consent form'}</Badge>}>
      <div className={styles.preview}>
        {kind === 'poll' ? (
          shown.length === 0 ? (
            <p className={styles.small}>Write the options and they show here.</p>
          ) : (
            <ul className={own.answers} aria-label="Options as parents see them">
              {shown.map((o, i) => (
                <li key={i} className={own.answer}>
                  {o}
                </li>
              ))}
            </ul>
          )
        ) : (
          <ul className={own.answers} aria-label="Answers as parents see them">
            {CONSENT_OPTIONS.map((o) => (
              <li key={o.value} className={own.answer}>
                {o.label}
              </li>
            ))}
          </ul>
        )}
        <p className={styles.small}>{kind === 'consent' ? 'A family with two children answers twice, once for each child.' : 'Any guardian of the family can answer. The latest answer stands.'}</p>
        <div className={styles.message}>
          <span className={styles.messageLabel}>Notification text</span>
          <p className={styles.messageText}>{note}</p>
        </div>
      </div>
    </Card>
  );
}
