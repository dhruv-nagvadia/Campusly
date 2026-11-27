import { Eye } from 'lucide-react';
import type { ChatOversightDto, ChatOversightRowDto } from '@/api/dto/chat';
import { Badge, Button, DataTable, type Column } from '@/components/ui';
import { CHAT_STATE_LABELS } from '@/domain/chat';
import { STATE_TONE, stamp, waitingText } from '../chatStaffUi';
import styles from '../chatStaff.module.css';

export const REPORTED_ONLY_REASON = 'This school lets leaders open a chat only after a message in it is reported.';

interface Props {
  rows: ChatOversightRowDto[];
  mode: ChatOversightDto['mode'];
  canOpen: boolean;
  /** Why no chat can be opened at all (the page is read only), else null. */
  openReason: string | null;
  onOpen: (row: ChatOversightRowDto) => void;
}

/** The reason Open chat is off for one row, or null when it is allowed. The own-thread rule is the server's answer when the dialog is sent. */
function reasonFor(row: ChatOversightRowDto, p: Props): string | null {
  if (!p.canOpen) return p.openReason ?? 'Your role cannot open a chat.';
  if (p.mode === 'reported_only' && row.reports === 0) return REPORTED_ONLY_REASON;
  return null;
}

/** State, the Reported tag with the number of open reports, and the waiting days: the flags of one row, as words. */
function Flags({ row }: { row: ChatOversightRowDto }) {
  return (
    <div className={styles.chips}>
      <Badge tone={STATE_TONE[row.state]}>{CHAT_STATE_LABELS[row.state]}</Badge>
      {row.openReports > 0 && <Badge tone="warning">{`Reported (${row.openReports})`}</Badge>}
      {row.openReports === 0 && row.reports > 0 && <Badge tone="neutral">Report resolved</Badge>}
      {row.waitingDays !== null && <Badge tone="info">{waitingText(row.waitingDays)}</Badge>}
    </div>
  );
}

function OpenButton({ row, p }: { row: ChatOversightRowDto; p: Props }) {
  const reason = reasonFor(row, p);
  return (
    <div className={styles.actions}>
      <Button size="sm" variant="secondary" iconLeft={<Eye size={16} aria-hidden="true" />} disabled={reason !== null} aria-label={`Open the chat of ${row.student.name} with ${row.teacher.name}`} onClick={() => p.onOpen(row)}>
        Open chat
      </Button>
      {reason && <p className={styles.small}>{reason}</p>}
    </div>
  );
}

const guardians = (row: ChatOversightRowDto): string => (row.guardianNames.length > 0 ? row.guardianNames.join(' and ') : 'No parent can use chat');
const lastText = (row: ChatOversightRowDto): string => (row.lastMessageAt !== null ? stamp(row.lastMessageAt) : 'No message yet');

/** One row per chat, no message text: a table from a wide container, cards below. Both are drawn and the style sheet shows one. */
export function ChatOversightRows(p: Props) {
  const { rows } = p;
  const columns: Column<ChatOversightRowDto>[] = [
    {
      key: 'student',
      header: 'Child',
      cell: (r) => (
        <div className={styles.cell}>
          <span className={styles.strong}>{r.student.name}</span>
          <span className={styles.small}>{`Class ${r.student.divisionLabel}`}</span>
        </div>
      ),
    },
    { key: 'guardians', header: 'Parents', cell: (r) => guardians(r) },
    {
      key: 'teacher',
      header: 'Teacher',
      cell: (r) => (
        <div className={styles.cell}>
          <span>{r.teacher.name}</span>
          <span className={styles.small}>{r.teacher.roleLabel}</span>
        </div>
      ),
    },
    { key: 'state', header: 'State', cell: (r) => <Flags row={r} /> },
    { key: 'count', header: 'Messages', align: 'right', cell: (r) => r.messageCount },
    { key: 'last', header: 'Last message', cell: (r) => lastText(r) },
    { key: 'actions', header: 'Actions', cell: (r) => <OpenButton row={r} p={p} /> },
  ];
  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable caption="Chats of the school" columns={columns} rows={rows} rowKey={(r) => r.id} />
      </div>
      <ul className={styles.cards} aria-label="Chats of the school">
        {rows.map((r) => (
          <li key={r.id} className={styles.card}>
            <div className={styles.cell}>
              <span className={styles.strong}>{`${r.student.name}, ${r.student.divisionLabel}`}</span>
              <span className={styles.small}>{`${r.teacher.name} (${r.teacher.roleLabel})`}</span>
              <span className={styles.small}>{`Parents: ${guardians(r)}`}</span>
            </div>
            <Flags row={r} />
            <span className={styles.small}>{`${r.messageCount} ${r.messageCount === 1 ? 'message' : 'messages'}. Last: ${lastText(r)}`}</span>
            <OpenButton row={r} p={p} />
          </li>
        ))}
      </ul>
    </div>
  );
}
