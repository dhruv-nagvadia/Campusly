import { useRef, useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { ParentAnswerItemDto, ParentFormDto } from '@/api/dto/communicationForms';
import { useAnswerParentFormMutation, useGetParentFormQuery } from '@/api/endpoints/communicationForms';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Radio, RadioGroup } from '@/components/ui';
import { id as newId } from '@/lib/ids';
import styles from '../answer.module.css';
import { answeredLine, itemKey } from './formHelpers';

const REASON_ID = 'form-answer-reason';

const NOTHING_TO_SAVE = {
  poll: 'Pick an answer to save.',
  consent: 'Pick an answer for at least one child.',
  change: 'Pick a different answer to change it.',
} as const;

/**
 * Flow 14a-2, screen a13: the answer block of a poll or consent form inside the parent's circular view (screen a10).
 * A poll has one answer for the family; a consent form one answer per child. The parent can change the answer until the school closes the form;
 * after that (or when the circular is withdrawn) the answers are shown read only. The server decides what is allowed.
 */
export function FormAnswerBlock({ circularId }: { circularId: string }) {
  const { data, isLoading, error, refetch } = useGetParentFormQuery({ circularId });
  // The answer call returns the new form, so the block shows it at once; the reload that follows replaces it with the same content.
  const [saved, setSaved] = useState<ParentFormDto | null>(null);
  const [seen, setSeen] = useState(data);
  if (data !== seen) {
    setSeen(data);
    setSaved(null);
  }
  const form = saved ?? data;

  return (
    <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={4}>
      {form && (
        <Card title={form.kind === 'poll' ? 'Your answer' : 'Your consent'}>
          <div className={styles.block}>
            {form.state === 'open' && form.canAnswer ? (
              <OpenForm form={form} circularId={circularId} onSaved={setSaved} onReload={() => void refetch()} />
            ) : (
              <ClosedForm form={form} />
            )}
          </div>
        </Card>
      )}
    </QueryState>
  );
}

interface OpenFormProps {
  form: ParentFormDto;
  circularId: string;
  onSaved: (form: ParentFormDto) => void;
  onReload: () => void;
}

function OpenForm({ form, circularId, onSaved, onReload }: OpenFormProps) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const requestId = useRef(newId('ans'));
  const [save, { isLoading }] = useAnswerParentFormMutation();

  const isPoll = form.kind === 'poll';
  const changes = form.answers.flatMap((item) => {
    const picked = draft[itemKey(item)];
    return picked !== undefined && picked !== item.answer ? [{ studentId: item.studentId, answer: picked }] : [];
  });
  const anySaved = form.answers.some((item) => item.answer !== null);
  const reason = changes.length > 0 ? null : anySaved ? NOTHING_TO_SAVE.change : isPoll ? NOTHING_TO_SAVE.poll : NOTHING_TO_SAVE.consent;

  const pick = (key: string, value: string) => {
    setDraft((cur) => ({ ...cur, [key]: value }));
    setConfirmation(null);
    setProblem(null);
    setFieldErrors({});
  };

  const submit = async () => {
    if (reason) return;
    setProblem(null);
    setFieldErrors({});
    try {
      const res = await save({ circularId, body: { answers: changes, clientRequestId: requestId.current } }).unwrap();
      requestId.current = newId('ans');
      setDraft({});
      setConfirmation(res.message);
      onSaved(res.form);
    } catch (e) {
      // A refusal is a final answer for this try: a new request id for the next one. A lost connection keeps the id, so a repeat cannot double save.
      if (!isApiError(e)) {
        setProblem(errorMessage(e));
        return;
      }
      requestId.current = newId('ans');
      const fields = e.data.fields ?? {};
      setFieldErrors(fields);
      const onlyChildFields = Object.keys(fields).length > 0 && Object.keys(fields).every((k) => k.startsWith('answer_'));
      if (!onlyChildFields) setProblem(fields.answers ?? e.data.message);
      // The form closed or the circular was withdrawn while the parent was choosing: reload so the block shows the closed state.
      if (e.data.code === 'FORM_CLOSED' || e.data.code === 'CIRCULAR_WITHDRAWN') onReload();
    }
  };

  return (
    <>
      {form.changeNote && <p className={styles.note}>{form.changeNote}</p>}
      {form.answers.map((item) => (
        <AnswerChoice
          key={itemKey(item)}
          item={item}
          options={form.options}
          circularId={circularId}
          picked={draft[itemKey(item)]}
          legend={isPoll ? 'Choose one option' : (item.childLabel ?? 'Child')}
          error={fieldErrors[`answer_${item.studentId}`]}
          disabled={isLoading}
          onPick={(value) => pick(itemKey(item), value)}
        />
      ))}
      {confirmation && <Alert tone="success">{confirmation}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}
      <div className={styles.actions}>
        <Button onClick={() => void submit()} loading={isLoading} disabled={reason !== null} aria-describedby={reason ? REASON_ID : undefined}>
          {anySaved ? 'Change answer' : 'Save answer'}
        </Button>
        {reason && (
          <p id={REASON_ID} className={styles.note}>
            {reason}
          </p>
        )}
      </div>
    </>
  );
}

interface AnswerChoiceProps {
  item: ParentAnswerItemDto;
  options: ParentFormDto['options'];
  circularId: string;
  picked: string | undefined;
  legend: string;
  error: string | undefined;
  disabled: boolean;
  onPick: (value: string) => void;
}

/** One group of radio buttons: the family's poll answer, or one child's consent. Under it, who gave the saved answer. */
function AnswerChoice({ item, options, circularId, picked, legend, error, disabled, onPick }: AnswerChoiceProps) {
  const current = picked ?? item.answer;
  const name = `answer-${circularId}-${itemKey(item)}`;
  return (
    <div className={styles.child}>
      <RadioGroup legend={legend} error={error}>
        {options.map((option) => (
          <Radio
            key={option.value}
            name={name}
            value={option.value}
            label={option.label}
            helper={item.answer === option.value ? 'Saved answer' : undefined}
            checked={current === option.value}
            disabled={disabled}
            onChange={() => onPick(option.value)}
          />
        ))}
      </RadioGroup>
      <p className={styles.note}>{answeredLine(item) ?? 'Not answered yet.'}</p>
    </div>
  );
}

/** Closed or withdrawn: the server sentence, then what stands, read only. */
function ClosedForm({ form }: { form: ParentFormDto }) {
  const isPoll = form.kind === 'poll';
  return (
    <>
      <Alert tone={form.state === 'withdrawn' ? 'warning' : 'info'}>{form.stateText ?? (isPoll ? 'This poll is closed.' : 'This form is closed.')}</Alert>
      {form.answers.map((item) => {
        const text = item.answerText ?? form.options.find((o) => o.value === item.answer)?.label ?? item.answer;
        const line = answeredLine(item);
        return (
          <div key={itemKey(item)} className={styles.child}>
            {!isPoll && <p className={styles.label}>{item.childLabel ?? 'Child'}</p>}
            {text ? (
              <p className={styles.value}>{isPoll ? `Your answer: ${text}` : text}</p>
            ) : (
              <p className={styles.value}>{isPoll ? 'You did not answer this poll.' : 'No answer. This counts as no consent.'}</p>
            )}
            {line && <p className={styles.note}>{line}</p>}
          </div>
        );
      })}
    </>
  );
}
