import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetParentChatTeachersQuery, useStartParentChatMutation } from '@/api/endpoints/chat';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Modal, Radio, RadioGroup, Select, TextArea, useToast } from '@/components/ui';
import { CHAT_TEXT_MAX, CHAT_TEXTS } from '@/domain/chat';
import { id as newId } from '@/lib/ids';
import { parentChatPath } from '../../communication/chatUi';
import styles from '../parentChat.module.css';

interface ParentChatNewDialogProps {
  open: boolean;
  onClose: () => void;
  /** Pre-chosen child and teacher (from the address, or "Write to the new teacher"). */
  childId?: string | undefined;
  staffId?: string | undefined;
}

/** "New message": the child (when there is more than one), the teacher (each one disabled with the reason beside the name), the first message. */
export function ParentChatNewDialog({ open, onClose, childId, staffId }: ParentChatNewDialogProps) {
  if (!open) return null;
  return <Body onClose={onClose} childId={childId} staffId={staffId} />;
}

function Body({ onClose, childId, staffId }: Omit<ParentChatNewDialogProps, 'open'>) {
  const { data, isLoading, error, refetch } = useGetParentChatTeachersQuery({});
  const [startChat, { isLoading: sending }] = useStartParentChatMutation();
  const toast = useToast();
  const navigate = useNavigate();
  const [pickedChild, setPickedChild] = useState(childId ?? '');
  const [pickedTeacher, setPickedTeacher] = useState(staffId ?? '');
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<{ text?: string; staffId?: string; general?: string }>({});
  const requestId = useRef(newId('chs'));

  const kids = data?.children ?? [];
  const current = kids.find((k) => k.student.id === pickedChild) ?? kids[0];
  const teachers = current?.teachers ?? [];
  const blocked = !!data && (!data.enabled || !data.canStart);
  const blockReason = data && !data.enabled ? CHAT_TEXTS.chatOff : (data?.startReason ?? null);

  const without = (key: keyof typeof errors) => (s: typeof errors): typeof errors => Object.fromEntries(Object.entries(s).filter(([k]) => k !== key));

  const submit = async () => {
    if (!current) return;
    const trimmed = text.trim();
    const next: typeof errors = {};
    if (!pickedTeacher || !teachers.some((t) => t.staffId === pickedTeacher && t.canStart)) next.staffId = 'Choose a teacher';
    if (!trimmed) next.text = CHAT_TEXTS.messageEmpty;
    else if (trimmed.length > CHAT_TEXT_MAX) next.text = CHAT_TEXTS.messageTooLong;
    setErrors(next);
    if (next.staffId || next.text) return;
    try {
      const res = await startChat({ studentId: current.student.id, staffId: pickedTeacher, text: trimmed, clientRequestId: requestId.current }).unwrap();
      requestId.current = newId('chs');
      if (res.heldUntil) toast(res.notice, 'info');
      onClose();
      void navigate(parentChatPath(res.thread.id));
    } catch (e) {
      if (!isApiError(e)) {
        // A lost connection keeps the id: sending again cannot save the message twice.
        setErrors({ general: errorMessage(e) });
        return;
      }
      requestId.current = newId('chs');
      const fields = e.data.fields ?? {};
      setErrors({ ...(fields.text ? { text: fields.text } : {}), ...(fields.staffId ? { staffId: fields.staffId } : {}), ...(!fields.text && !fields.staffId ? { general: e.data.message } : {}) });
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={sending}
      size="md"
      title="New message"
      description="Choose who to write to. Teachers and school leaders can read chats."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={sending} disabled={blocked || !current}>
            Send
          </Button>
        </>
      }
    >
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {data && (
          <form
            noValidate
            className={styles.dialogForm}
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {blocked && <Alert tone="warning">{blockReason ?? CHAT_TEXTS.chatOff}</Alert>}
            {errors.general && <Alert tone="danger">{errors.general}</Alert>}
            {kids.length === 0 && <Alert tone="info">No teacher can be written to yet.</Alert>}
            {kids.length > 1 && (
              <Select
                label="Choose a child"
                value={current?.student.id ?? ''}
                onChange={(e) => {
                  setPickedChild(e.target.value);
                  setPickedTeacher('');
                  setErrors({});
                }}
                options={kids.map((k) => ({ value: k.student.id, label: `${k.student.name} · ${k.student.divisionLabel}` }))}
              />
            )}
            {current && (
              <RadioGroup legend="Choose a teacher" {...(errors.staffId ? { error: errors.staffId } : {})}>
                {teachers.map((t) => (
                  <Radio
                    key={t.staffId}
                    name="chat-teacher"
                    value={t.staffId}
                    checked={pickedTeacher === t.staffId}
                    disabled={!t.canStart || blocked}
                    onChange={() => {
                      setPickedTeacher(t.staffId);
                      setErrors(without('staffId'));
                    }}
                    label={`${t.name} · ${t.roleLabel}`}
                    helper={!t.canStart ? (t.reason ?? 'You cannot write to this teacher.') : t.threadId ? 'Chat started' : undefined}
                  />
                ))}
              </RadioGroup>
            )}
            <TextArea
              label="Message"
              value={text}
              rows={4}
              onChange={(e) => {
                setText(e.target.value);
                setErrors(without('text'));
              }}
              error={errors.text}
              helper={CHAT_TEXTS.noNumbers}
              disabled={blocked}
              autoComplete="off"
            />
            <p className={styles.small}>{`${text.length.toLocaleString('en-IN')} of ${CHAT_TEXT_MAX.toLocaleString('en-IN')}`}</p>
          </form>
        )}
      </QueryState>
    </Modal>
  );
}
