import { SearchX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ChatStartResultDto, TeacherChatStudentDto } from '@/api/dto/chat';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetTeacherChatStudentsQuery, useStartTeacherChatMutation } from '@/api/endpoints/chat';
import { Alert, Button, EmptyState, Modal, Select, Skeleton, TextArea, TextField } from '@/components/ui';
import { CHAT_CHOICES_MAX, CHAT_TEXT_MAX, CHAT_TEXTS } from '@/domain/chat';
import { id } from '@/lib/ids';
import { pageCount } from './CircularUi';
import styles from '../chatStaff.module.css';

interface Props {
  schoolId: string;
  /** A thread exists or was just written into: the page opens it. */
  onDone: (result: ChatStartResultDto) => void;
  /** The thread that already exists for a child: the page opens it without writing. */
  onOpenExisting: (threadId: string) => void;
  onClose: () => void;
}

/** "5-A, roll 12, Class teacher" */
const detail = (c: TeacherChatStudentDto): string => `Class ${c.student.divisionLabel}${c.rollNo !== null ? `, roll ${c.rollNo}` : ''} · ${c.roleLabel}`;

/** Step 1: choose a child you teach (search, division, page). Step 2: write the first message. A child with a thread offers Open chat; a child nobody can be reached for is disabled with the reason. */
export function TeacherChatNewDialog({ schoolId, onDone, onOpenExisting, onClose }: Props) {
  const [chosen, setChosen] = useState<TeacherChatStudentDto | null>(null);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search, q]);

  if (chosen) return <Compose schoolId={schoolId} child={chosen} onBack={() => setChosen(null)} onDone={onDone} onClose={onClose} />;

  return (
    <Picker
      schoolId={schoolId}
      search={search}
      onSearch={setSearch}
      q={q}
      divisionId={divisionId}
      onDivision={(v) => {
        setDivisionId(v);
        setPage(1);
      }}
      page={page}
      onPage={setPage}
      onChoose={(c) => (c.threadId ? onOpenExisting(c.threadId) : setChosen(c))}
      onClose={onClose}
    />
  );
}

interface PickerProps {
  schoolId: string;
  search: string;
  onSearch: (v: string) => void;
  q: string;
  divisionId: string;
  onDivision: (v: string) => void;
  page: number;
  onPage: (n: number) => void;
  onChoose: (c: TeacherChatStudentDto) => void;
  onClose: () => void;
}

function Picker({ schoolId, search, onSearch, q, divisionId, onDivision, page, onPage, onChoose, onClose }: PickerProps) {
  const { data, isLoading, isFetching, error, refetch } = useGetTeacherChatStudentsQuery({ schoolId, ...(divisionId ? { divisionId } : {}), ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) });
  const filtered = q !== '' || divisionId !== '';
  return (
    <Modal open onClose={onClose} size="md" title="New message" description="Choose a child you teach. The message goes to the parents of that child. Phone numbers are never shown." footer={<Button variant="secondary" onClick={onClose}>Cancel</Button>}>
      <div className={styles.dialogStack}>
        <div className={styles.pickerTools}>
          <TextField label="Find a child" type="search" value={search} onChange={(e) => onSearch(e.target.value)} placeholder="Child or parent name" />
          {data && data.divisions.length > 1 && (
            <Select label="Class" value={divisionId} onChange={(e) => onDivision(e.target.value)} options={[{ value: '', label: 'All my classes' }, ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]} />
          )}
        </div>
        {isLoading ? (
          <Skeleton lines={5} />
        ) : !data ? (
          <Alert tone="danger" title="We could not load your children" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
            {errorMessage(error)}
          </Alert>
        ) : data.items.length === 0 ? (
          <EmptyState icon={SearchX} title={q ? `No child matches "${q}".` : filtered ? 'No child matches these filters.' : 'You do not teach any child yet.'}>
            {q || filtered ? undefined : 'You can only chat about children you teach.'}
          </EmptyState>
        ) : (
          <div className={isFetching ? styles.busy : undefined} aria-busy={isFetching || undefined}>
            <ul className={styles.pickList} aria-label="Children you teach">
              {data.items.map((c) => (
                <li key={c.student.id} className={styles.pickRow}>
                  <div className={styles.cell}>
                    <span className={styles.strong}>{c.student.name}</span>
                    <span className={styles.small}>{detail(c)}</span>
                    <span className={styles.small}>{c.guardianNames !== '' ? `Parents: ${c.guardianNames}` : 'No parent can use chat'}</span>
                    {!c.canStart && !c.threadId && <span className={styles.small}>{c.reason ?? 'No parent of this child can use chat. Ask the school office.'}</span>}
                  </div>
                  <Button size="sm" variant="secondary" disabled={!c.canStart && !c.threadId} aria-label={`${c.threadId ? 'Open the chat about' : 'Write about'} ${c.student.name}`} onClick={() => onChoose(c)}>
                    {c.threadId ? 'Open chat' : 'Write'}
                  </Button>
                </li>
              ))}
            </ul>
            {data.total > data.pageSize && (
              <nav className={styles.pickPager} aria-label="Pages of children">
                <span className={styles.small}>{`Page ${data.page} of ${pageCount(data.total, data.pageSize || CHAT_CHOICES_MAX)}`}</span>
                <span className={styles.pickPagerButtons}>
                  <Button size="sm" variant="secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
                    Previous page
                  </Button>
                  <Button size="sm" variant="secondary" disabled={data.page >= pageCount(data.total, data.pageSize || CHAT_CHOICES_MAX)} onClick={() => onPage(data.page + 1)}>
                    Next page
                  </Button>
                </span>
              </nav>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

interface ComposeProps {
  schoolId: string;
  child: TeacherChatStudentDto;
  onBack: () => void;
  onDone: (result: ChatStartResultDto) => void;
  onClose: () => void;
}

function Compose({ schoolId, child, onBack, onDone, onClose }: ComposeProps) {
  const [start, { isLoading }] = useStartTeacherChatMutation();
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [general, setGeneral] = useState<string | null>(null);
  // One key for this message: a second press, or a retry after a lost connection, is saved once.
  const requestId = useRef(id('chs'));

  const own = text.trim().length === 0 ? CHAT_TEXTS.messageEmpty : text.length > CHAT_TEXT_MAX ? CHAT_TEXTS.messageTooLong : null;
  const shown = (tried ? own : null) ?? problem ?? undefined;

  const submit = async () => {
    setTried(true);
    setProblem(null);
    setGeneral(null);
    if (own !== null) return;
    try {
      const res = await start({ schoolId, body: { studentId: child.student.id, text: text.trim(), clientRequestId: requestId.current } }).unwrap();
      onDone(res);
    } catch (e) {
      if (isApiError(e)) {
        const field = e.data.fields?.text;
        if (field || e.data.code === 'PHONE_NUMBER_NOT_ALLOWED') setProblem(field ?? e.data.message);
        else setGeneral(e.data.message);
      } else setGeneral(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      size="md"
      title={`Message about ${child.student.firstName}`}
      description={`To ${child.guardianNames}. ${detail(child)}.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onBack} disabled={isLoading}>
            Back
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send
          </Button>
        </div>
      }
    >
      <div className={styles.dialogStack}>
        {general && <Alert tone="danger">{general}</Alert>}
        <TextArea
          label="Message"
          required
          rows={5}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          disabled={isLoading}
          error={shown}
          helper={`${text.length} of ${CHAT_TEXT_MAX} characters. ${CHAT_TEXTS.noNumbers} A message written at night is delivered when the quiet hours end.`}
        />
      </div>
    </Modal>
  );
}
