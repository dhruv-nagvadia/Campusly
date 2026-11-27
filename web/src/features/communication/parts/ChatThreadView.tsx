import { ArrowDown, Lock } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  ChatMessageDto,
  ChatReportResultDto,
  ChatSendInputDto,
  ChatSendResultDto,
  ChatSide,
  ChatThreadDto,
} from '@/api/dto/chat';
import { Alert, Button, IconButton, useToast } from '@/components/ui';
import { CHAT_TEXTS } from '@/domain/chat';
import { id as newId } from '@/lib/ids';
import { CHAT_LOAD_OLDER, failureOf } from './chatThreadText';
import { ChatThreadComposer } from './ChatThreadComposer';
import { ChatThreadMessages, type ChatThreadEntry } from './ChatThreadMessages';
import { ChatThreadReportDialog } from './ChatThreadReportDialog';
import styles from './ChatThread.module.css';

interface Pending {
  requestId: string;
  text: string;
  sentAt: number;
  status: 'sending' | 'failed';
  /** The saved message, kept in the list until the thread read brings it in. */
  saved?: ChatMessageDto;
}

export interface ChatThreadViewProps {
  thread: ChatThreadDto;
  /** Which side is looking: the pending bubble is written on this side. */
  side: ChatSide;
  /** The page's header block (names, state tag, away line). */
  header: ReactNode;
  /** "Messages with Isha Menon" */
  messagesLabel: string;
  /** Sends one message (the mutation of the page, `.unwrap()`ed). A thrown API error is handled here. */
  send: (input: ChatSendInputDto) => Promise<ChatSendResultDto>;
  report: (messageId: string, reason: string) => Promise<ChatReportResultDto>;
  /** Marks the other side's delivered messages read; called once while the thread is on screen and visible and has unread messages. */
  markRead: () => Promise<unknown>;
  /** Loads the page of messages before `before` (the lazy thread query of the page). */
  fetchOlder: (before: string) => Promise<ChatThreadDto>;
  /** Ask the server again (after a refusal that means the thread changed: closed, switched off, limit). */
  reload: () => void;
  /** Replaces the message box whatever `can.send` says (the parent's first-use notice). */
  gate?: ReactNode;
  /** Under the reason card when sending is not allowed (for example the button "Write to the new teacher"). */
  reasonAction?: ReactNode;
}

/**
 * The thread both sides share (a18, a19): the header slot, "Load older messages", messages by day with ticks and marks, the latest-message button,
 * then the message box, or the reason why there is none. It sends with a pending bubble ("Not sent. Try again." with Resend on a lost connection;
 * the same `clientRequestId` goes again), reports a message through a dialog, marks the thread read while it is on screen and scrolls to the
 * newest message when it opens, when the person sends, and when a new message arrives while they are at the end.
 *
 * Refresh: the page asks the thread query for `pollingInterval: CHAT_POLL_MS` with `skipPollingIfUnfocused: true` (`chatThreadText.ts`).
 */
export function ChatThreadView({ thread, side, header, messagesLabel, send, report, markRead, fetchOlder, reload, gate, reasonAction }: ChatThreadViewProps) {
  const toast = useToast();
  const [pending, setPending] = useState<Pending[]>([]);
  const [older, setOlder] = useState<ChatMessageDto[]>([]);
  const [olderPage, setOlderPage] = useState<{ hasOlder: boolean; cursor: string | null } | null>(null);
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<ChatMessageDto | null>(null);
  const [atEnd, setAtEnd] = useState(true);
  const scroller = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const atEndRef = useRef(true);
  const readKey = useRef('');
  const lastScrolled = useRef<string | null>(null);

  const hasOlder = olderPage ? olderPage.hasOlder : thread.hasOlder;
  const cursor = olderPage ? olderPage.cursor : thread.olderCursor;

  /* ---------- the list: older pages, the newest page, then messages still on their way ---------- */
  const entries = useMemo<ChatThreadEntry[]>(() => {
    const seen = new Set<string>();
    const saved: ChatThreadEntry[] = [];
    for (const m of [...older, ...thread.messages]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      saved.push({ message: m });
    }
    const own: ChatThreadEntry[] = [];
    for (const p of pending) {
      if (p.saved) {
        if (!seen.has(p.saved.id)) own.push({ message: p.saved });
      } else {
        own.push({
          message: {
            id: p.requestId,
            side,
            mine: true,
            senderName: 'You',
            text: p.text,
            sentAt: p.sentAt,
            heldUntil: null,
            deliveredAt: null,
            readAt: null,
            state: 'delivered',
            reported: false,
            canReport: false,
          },
          pending: p.status,
          requestId: p.requestId,
        });
      }
    }
    return [...saved, ...own];
  }, [older, thread.messages, pending, side]);

  // A sent message leaves the pending list once the thread read has it.
  const threadIds = useMemo(() => new Set(thread.messages.map((m) => m.id)), [thread.messages]);
  useEffect(() => {
    setPending((list) => (list.some((p) => p.saved && threadIds.has(p.saved.id)) ? list.filter((p) => !(p.saved && threadIds.has(p.saved.id))) : list));
  }, [threadIds]);

  /* ---------- scroll to the latest ---------- */
  const scrollToLatest = useCallback((smooth: boolean) => {
    const box = scroller.current;
    if (box && box.scrollHeight > box.clientHeight + 1) {
      if (typeof box.scrollTo === 'function') box.scrollTo({ top: box.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
      else box.scrollTop = box.scrollHeight;
    } else foot.current?.scrollIntoView?.({ block: 'end', behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  const hasEntries = entries.length > 0;
  useEffect(() => {
    const el = endRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([hit]) => {
        const seen = !!hit?.isIntersecting;
        atEndRef.current = seen;
        setAtEnd(seen);
      },
      { rootMargin: '0px 0px 120px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasEntries]);

  const last = entries[entries.length - 1];
  const lastKey = last ? last.message.id : null;
  const lastMine = !!last?.message.mine;
  useEffect(() => {
    if (!lastKey || lastScrolled.current === lastKey) return;
    const first = lastScrolled.current === null;
    lastScrolled.current = lastKey;
    // Always on opening; later only for the person's own message or when they were already at the end (never pull them away from older text).
    if (first || lastMine || atEndRef.current) scrollToLatest(!first);
  }, [lastKey, lastMine, scrollToLatest]);

  /* ---------- reading ---------- */
  useEffect(() => {
    if (thread.unread <= 0) return;
    const key = `${thread.id}:${thread.unread}:${thread.lastMessageAt ?? 0}`;
    const run = () => {
      if (document.visibilityState === 'hidden' || readKey.current === key) return;
      readKey.current = key;
      void Promise.resolve(markRead()).catch(() => undefined);
    };
    run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [thread.id, thread.unread, thread.lastMessageAt, markRead]);

  /* ---------- older messages ---------- */
  const loadOlder = async () => {
    if (!cursor) return;
    setOlderBusy(true);
    setOlderError(null);
    try {
      const page = await fetchOlder(cursor);
      setOlder((list) => [...page.messages, ...list]);
      setOlderPage({ hasOlder: page.hasOlder, cursor: page.olderCursor });
    } catch (e) {
      setOlderError(failureOf(e).message);
    } finally {
      setOlderBusy(false);
    }
  };

  /* ---------- sending ---------- */
  const run = async (item: Pending): Promise<string | null> => {
    setPending((list) => (list.some((p) => p.requestId === item.requestId) ? list.map((p) => (p.requestId === item.requestId ? { ...p, status: 'sending' } : p)) : [...list, item]));
    try {
      const res = await send({ text: item.text, clientRequestId: item.requestId });
      setPending((list) => list.map((p) => (p.requestId === item.requestId ? { ...p, status: 'sending', saved: res.message } : p)));
      if (res.heldUntil) toast(res.notice, 'info');
      return null;
    } catch (e) {
      const f = failureOf(e);
      if (!f.answered) {
        // Connection lost: keep the bubble with Resend; the same request id cannot be saved twice.
        setPending((list) => list.map((p) => (p.requestId === item.requestId ? { ...p, status: 'failed' } : p)));
        return null;
      }
      setPending((list) => list.filter((p) => p.requestId !== item.requestId));
      if (f.stale) reload();
      return f.textError ?? f.message;
    }
  };

  const submit = async (text: string): Promise<string | null> => {
    const trimmed = text.trim();
    if (!trimmed) return CHAT_TEXTS.messageEmpty;
    if (trimmed.length > thread.textMax) return CHAT_TEXTS.messageTooLong;
    return run({ requestId: newId('chm'), text: trimmed, sentAt: Date.now(), status: 'sending' });
  };

  const resend = (requestId: string) => {
    const item = pending.find((p) => p.requestId === requestId);
    if (item) void run(item);
  };

  /* ---------- reporting ---------- */
  const confirmReport = async (message: ChatMessageDto, reason: string): Promise<string | null> => {
    try {
      const res = await report(message.id, reason);
      setReporting(null);
      toast(res.message);
      return null;
    } catch (e) {
      const f = failureOf(e);
      if (f.stale) reload();
      return f.message;
    }
  };

  const canSend = thread.can.send;
  return (
    <div className={styles.thread}>
      <div className={styles.threadHead}>{header}</div>
      <div className={styles.scroller} ref={scroller}>
        {hasOlder && (
          <div className={styles.older}>
            <Button variant="secondary" size="sm" loading={olderBusy} onClick={() => void loadOlder()}>
              {CHAT_LOAD_OLDER}
            </Button>
            {olderError && <Alert tone="danger">{olderError}</Alert>}
          </div>
        )}
        {entries.length === 0 ? (
          <p className={styles.empty}>No messages yet.</p>
        ) : (
          <ChatThreadMessages entries={entries} label={messagesLabel} canReport={thread.can.report} onReport={setReporting} onResend={resend} endRef={endRef} />
        )}
        {!atEnd && entries.length > 0 && (
          <div className={styles.jump}>
            <IconButton className={styles.jumpButton} variant="secondary" label="Go to the latest message" icon={<ArrowDown size={18} />} onClick={() => scrollToLatest(true)} />
          </div>
        )}
      </div>
      <div className={styles.foot} ref={foot}>
        {gate ? (
          gate
        ) : canSend ? (
          <ChatThreadComposer hint={thread.hint} deskLine={thread.deskLine} max={thread.textMax} leftToday={thread.leftToday} onSend={submit} />
        ) : (
          <div className={styles.reason}>
            <p className={styles.reasonLine}>
              <Lock size={16} aria-hidden="true" className={styles.reasonIcon} />
              <span>{thread.sendReason ?? thread.stateText ?? CHAT_TEXTS.closedBySchool}</span>
            </p>
            {reasonAction}
          </div>
        )}
      </div>
      <ChatThreadReportDialog message={reporting} onClose={() => setReporting(null)} onConfirm={confirmReport} />
    </div>
  );
}
