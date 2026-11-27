import { useEffect, useState, type ReactNode } from 'react';
import { useBlocker } from 'react-router-dom';
import type { CommunicationRulesResultDto, SenderRoleKey } from '@/api/dto/communication';
import { errorMessage } from '@/api/dto/common';
import { useSaveCommunicationRulesMutation } from '@/api/endpoints/communication';
import { Alert, Button, Card, Checkbox, Modal, PageHeader, Select, Switch, TextField, useToast } from '@/components/ui';
import { CHAT_OVERSIGHT_MODES, CHAT_OVERSIGHT_MODE_LABELS } from '@/domain/chat';
import { formatDateTime } from '@/lib/format';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import {
  APPROVER_LABELS,
  chatPreview,
  EMERGENCY_ROLES,
  NUMBER_KEYS,
  NUMBER_LABELS,
  RULE_LIMITS,
  rulesOf,
  rulesProblems,
  SENDER_ROLE_LABELS,
  toDraft,
  WHOLE_SCHOOL_ROLES,
  type NumberKey,
  type RulesDraft,
} from './RulesDraft';
import styles from './Rules.module.css';

const READ_ONLY_FALLBACK = 'Only the Principal changes the communication rules.';
const APPLIES_AFTER = 'Changes apply to messages sent after you save.';
const TIME_KEYS = ['quietFrom', 'quietTo', 'chatDeskFrom', 'chatDeskTo', 'chatOversight', 'chatOn'] as const;
const KNOWN_FIELDS: readonly string[] = [...TIME_KEYS, ...NUMBER_KEYS];

const digits = (v: string): string => v.replace(/[^\d]/g, '');
/** Only characters a time can hold get through; the format itself is checked on Save. */
const timeText = (v: string): string => v.replace(/[^\d:]/g, '').slice(0, 5);

const NUMBER_HELPERS: Record<NumberKey, string> = {
  waitMinutes: 'Parents who have not read a circular get WhatsApp after this wait.',
  maxReminders: 'How many times the school can remind the families who have not read.',
  reminderGapHours: 'At least this long between two reminders.',
  maxAttachments: 'Attachments on one circular.',
  maxFileMb: 'Each file, in megabytes.',
  studentFromClass: 'Students of this class and above see school notices on their own login.',
};

/** Flow 14a-1, screen a4: the editable rules form, the saved summary and the Save row. */
export function RulesView({ schoolId, data, credits }: { schoolId: string; data: CommunicationRulesResultDto; credits: ReactNode }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveCommunicationRulesMutation();
  const [edit, setEdit] = useState<RulesDraft | null>(null);
  const [tried, setTried] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  // What the server returned after a save, shown until the refetch brings the same values (no flash of the old ones).
  const [fresh, setFresh] = useState<{ from: CommunicationRulesResultDto; result: CommunicationRulesResultDto } | null>(null);
  const base = fresh && fresh.from === data ? fresh.result : data;

  const baseDraft = toDraft(base.rules);
  const draft = edit ?? baseDraft;
  const dirty = edit !== null && JSON.stringify(edit) !== JSON.stringify(baseDraft);
  const locked = !base.can.edit || saving;
  const reason = base.can.edit ? null : (base.readOnlyReason ?? READ_ONLY_FALLBACK);

  const blocker = useBlocker(dirty && !saving);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const change = (patch: Partial<RulesDraft>) => {
    setEdit({ ...draft, ...patch });
    setServerErrors({});
    setFormError(null);
  };
  const tick = (key: 'wholeSchoolRoles' | 'emergencyRoles', all: readonly SenderRoleKey[], role: SenderRoleKey, on: boolean) =>
    change({ [key]: all.filter((r) => (r === role ? on : draft[key].includes(r))) });

  const errors: FormErrors = { ...serverErrors, ...(tried ? rulesProblems(draft) : {}) };

  const submit = async () => {
    setTried(true);
    setFormError(null);
    if (Object.keys(rulesProblems(draft)).length > 0) return focusFirstError();
    try {
      const result = await save({ schoolId, body: rulesOf(draft) }).unwrap();
      setFresh({ from: data, result });
      setEdit(null);
      setTried(false);
      setServerErrors({});
      toast('Communication rules saved');
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        const mapped: FormErrors = {};
        const rest: string[] = [];
        for (const [name, msg] of Object.entries(fields)) {
          const k = name.replace(/^rules\./, '');
          if (KNOWN_FIELDS.includes(k)) mapped[k] = msg;
          else rest.push(msg);
        }
        setServerErrors(mapped);
        setFormError(rest.length > 0 ? rest.join(' ') : null);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const discard = () => {
    setEdit(null);
    setTried(false);
    setServerErrors({});
    setFormError(null);
  };

  const numberBox = (k: NumberKey) => (
    <TextField
      key={k}
      label={NUMBER_LABELS[k]}
      required
      inputMode="numeric"
      autoComplete="off"
      value={draft[k]}
      onChange={(e) => change({ [k]: digits(e.target.value) })}
      disabled={locked}
      error={errors[k]}
      helper={`${NUMBER_HELPERS[k]} ${RULE_LIMITS[k].min} to ${RULE_LIMITS[k].max}.`}
    />
  );

  return (
    <div className={styles.page}>
      <PageHeader title="Communication rules" subtitle="Set when messages go out, who may send them, and how many reminders and files are allowed." />
      {reason && <Alert tone="info">{reason}</Alert>}
      {!base.saved && (
        <Alert tone="warning" title="Using standard settings.">
          Save the rules to confirm them for your school.
        </Alert>
      )}
      {formError && <Alert tone="danger">{formError}</Alert>}

      {credits}

      <form
        noValidate
        className={styles.page}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Card title="Quiet hours">
          <div className={styles.stack}>
            <p className={styles.muted}>WhatsApp, SMS and email wait until the quiet hours end. The app shows a circular at once. Emergency ignores quiet hours.</p>
            <div className={styles.fields}>
              <TextField
                label="Quiet hours from"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.quietFrom}
                onChange={(e) => change({ quietFrom: timeText(e.target.value) })}
                disabled={locked}
                error={errors.quietFrom}
                helper="As HH:MM, for example 21:00."
              />
              <TextField
                label="Quiet hours to"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.quietTo}
                onChange={(e) => change({ quietTo: timeText(e.target.value) })}
                disabled={locked}
                error={errors.quietTo}
                helper="As HH:MM, for example 07:00. May be after midnight."
              />
            </div>
          </div>
        </Card>

        <Card title="Who may send">
          <div className={styles.stack}>
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Who may send to the whole school</legend>
              <ul className={styles.ticks}>
                {WHOLE_SCHOOL_ROLES.map((r) => (
                  <li key={r}>
                    <Checkbox label={SENDER_ROLE_LABELS[r]} checked={draft.wholeSchoolRoles.includes(r)} onChange={(e) => tick('wholeSchoolRoles', WHOLE_SCHOOL_ROLES, r, e.target.checked)} disabled={locked} />
                  </li>
                ))}
              </ul>
              <p className={styles.small}>Everyone ticked here can send a circular to all parents. A class or a division follows the sender's role and scope, not this list.</p>
            </fieldset>
            <fieldset className={styles.group}>
              <legend className={styles.legend}>Who may mark a circular Emergency</legend>
              <ul className={styles.ticks}>
                {EMERGENCY_ROLES.map((r) => (
                  <li key={r}>
                    <Checkbox label={SENDER_ROLE_LABELS[r]} checked={draft.emergencyRoles.includes(r)} onChange={(e) => tick('emergencyRoles', EMERGENCY_ROLES, r, e.target.checked)} disabled={locked} />
                  </li>
                ))}
              </ul>
              <p className={styles.small}>An Emergency circular goes on every ticked channel at once, even in quiet hours.</p>
            </fieldset>
          </div>
        </Card>

        <Card title="Teacher circulars">
          <div className={styles.stack}>
            <Switch
              label="A teacher's circular needs approval before parents see it"
              checked={draft.teacherApproval}
              onChange={(e) => change({ teacherApproval: e.target.checked })}
              disabled={locked}
              helper="When Off, a teacher's circular goes at once. A teacher can still write only to their own divisions."
            />
            <div className={styles.fields}>
              <Select
                label="Who approves"
                value={draft.approver}
                onChange={(e) => change({ approver: e.target.value as RulesDraft['approver'] })}
                disabled={locked || !draft.teacherApproval}
                options={(Object.keys(APPROVER_LABELS) as RulesDraft['approver'][]).map((a) => ({ value: a, label: APPROVER_LABELS[a] }))}
                helper={draft.teacherApproval ? "The Coordinator of the class's scope; the Principal when there is none." : 'Used only when approval is On.'}
              />
            </div>
          </div>
        </Card>

        <Card title="Delivery, reminders and files">
          <div className={styles.fields}>
            {numberBox('waitMinutes')}
            {numberBox('maxReminders')}
            {numberBox('reminderGapHours')}
            {numberBox('maxAttachments')}
            {numberBox('maxFileMb')}
            {numberBox('studentFromClass')}
          </div>
        </Card>

        <Card title="Parent chat">
          <div className={styles.stack}>
            <p className={styles.muted}>Parents and teachers write to each other in the app. Phone numbers are never shared. Changes apply to messages sent after you save.</p>
            <div className={styles.fields}>
              <div className={styles.span}>
                <Switch
                  label="Chat is on"
                  checked={draft.chatOn}
                  onChange={(e) => (e.target.checked ? change({ chatOn: true }) : setConfirmOff(true))}
                  disabled={locked}
                  helper={draft.chatOn ? 'Switch it off to stop all new messages. Existing chats can still be read.' : 'Chat is off: nobody can send a message or start a chat.'}
                />
              </div>
              <div className={styles.span}>
                <Switch
                  label="Parents can start a chat"
                  checked={draft.parentsCanChat}
                  onChange={(e) => change({ parentsCanChat: e.target.checked })}
                  disabled={locked}
                  helper={draft.parentsCanChat ? 'Teachers can always start a chat with the parents of a child they teach.' : 'Only teachers start a chat. A parent can reply when a teacher writes.'}
                />
              </div>
              <Select
                label="Chat with"
                value={draft.chatWith}
                onChange={(e) => change({ chatWith: e.target.value === 'all_teachers' ? 'all_teachers' : 'class_teacher' })}
                disabled={locked}
                options={[
                  { value: 'class_teacher', label: 'Class teacher only' },
                  { value: 'all_teachers', label: 'Class teacher and subject teachers' },
                ]}
                helper="Who a parent can choose when starting a chat."
              />
              <Select
                label="Who can open a chat"
                value={draft.chatOversight}
                onChange={(e) => change({ chatOversight: e.target.value === 'reported_only' ? 'reported_only' : 'any_thread' })}
                disabled={locked}
                error={errors.chatOversight}
                options={CHAT_OVERSIGHT_MODES.map((m) => ({ value: m, label: CHAT_OVERSIGHT_MODE_LABELS[m] }))}
                helper="School leaders open a chat on the Chat oversight page. Every opening is recorded and the parent notice says so."
              />
              <TextField
                label="Teachers usually reply from"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.chatDeskFrom}
                onChange={(e) => change({ chatDeskFrom: timeText(e.target.value) })}
                disabled={locked}
                error={errors.chatDeskFrom}
                helper="As HH:MM, for example 08:00. Shown to parents; nobody is held to it."
              />
              <TextField
                label="Teachers usually reply until"
                required
                inputMode="numeric"
                autoComplete="off"
                placeholder="HH:MM"
                value={draft.chatDeskTo}
                onChange={(e) => change({ chatDeskTo: timeText(e.target.value) })}
                disabled={locked}
                error={errors.chatDeskTo}
                helper="As HH:MM, for example 16:00, on the same day."
              />
            </div>
            <ul className={styles.preview} aria-live="polite" aria-label="What the chat settings mean">
              {chatPreview(draft).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="In short">
          <div className={styles.stack}>
            <ul className={styles.preview} aria-live="polite">
              {base.preview.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {dirty && <p className={styles.small}>This summary changes after you save.</p>}
          </div>
        </Card>

        <div className={styles.stack}>
          <div className={styles.buttons}>
            <Button type="submit" loading={saving} disabled={!base.can.edit || !dirty}>
              Save rules
            </Button>
            <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
              Discard changes
            </Button>
          </div>
          {reason && <p className={styles.small}>{reason}</p>}
          {dirty && <p className={styles.small}>You have changes that are not saved.</p>}
          <p className={styles.small}>{APPLIES_AFTER}</p>
          {base.updatedBy && base.updatedAt !== null && <p className={styles.small}>{`Last saved by ${base.updatedBy}, ${formatDateTime(base.updatedAt)}.`}</p>}
        </div>
      </form>

      <Modal
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title="Switch chat off?"
        description="Parents and teachers will not be able to send messages until you switch chat on again. Existing chats can still be read. The change applies when you save."
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => setConfirmOff(false)}>
              Keep chat on
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                change({ chatOn: false });
                setConfirmOff(false);
              }}
            >
              Switch chat off
            </Button>
          </div>
        }
      />

      <Modal
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title="Leave without saving?"
        description="Your changes to the communication rules are not saved."
        footer={
          <div className={styles.footerButtons}>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              Stay here
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Leave and discard
            </Button>
          </div>
        }
      />
    </div>
  );
}
