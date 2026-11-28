import { AUTO_REPLIES } from '@/mock/data/messages';
import { db } from '@/mock/db';
import { MockHttpError } from '@/mock/mockError';
import { newId, nowIso, requireProfile } from '@/mock/session';
import type { MockHandler } from '@/mock/types';
import type { ChatThread, SendMessageBody } from '@/redux/api/chat/types';
import type { AnswerCircularBody, Circular, MarkCircularReadBody, MessagesSummary } from '@/redux/api/messages/types';

const REPLY_DELAY_MS = 2500;
let replyIndex = 0;

const findThread = (id: string): ChatThread => {
  const thread = db.threads.find((item) => item.id === id);
  if (!thread) throw new MockHttpError(404, 'This chat is closed.');
  return thread;
};

export const addMessage = (threadId: string, from: 'me' | 'them', text: string): void => {
  findThread(threadId).messages.push({ id: newId('msg'), from, text, sentAt: nowIso() });
};

/** In the demo the teacher answers a few seconds later. */
export const queueAutoReply = (threadId: string): void => {
  setTimeout(() => {
    addMessage(threadId, 'them', AUTO_REPLIES[replyIndex % AUTO_REPLIES.length]);
    replyIndex += 1;
  }, REPLY_DELAY_MS);
};

const unreadFor = (thread: ChatThread): number => {
  const last = thread.messages[thread.messages.length - 1];
  return last?.from === 'them' && last.id.startsWith('msg_') ? 1 : 0;
};

const findCircular = (id: string): Circular => {
  const circular = db.circulars.find((item) => item.id === id);
  if (!circular) throw new MockHttpError(404, 'This circular was withdrawn by the school.');
  return circular;
};

export const messagesRoutes: Record<string, MockHandler> = {
  'GET /messages': (): MessagesSummary => {
    requireProfile();
    const circulars = [...db.circulars].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    return {
      circulars,
      threads: db.threads.map((thread) => {
        const last = thread.messages[thread.messages.length - 1];
        return {
          id: thread.id,
          teacherName: thread.teacherName,
          initials: thread.initials,
          roleLabel: thread.roleLabel,
          lastMessage: last ? `${last.from === 'me' ? 'You: ' : ''}${last.text}` : 'No messages yet',
          lastAt: last?.sentAt ?? nowIso(),
          unread: unreadFor(thread),
          replyWindow: thread.replyWindow,
        };
      }),
      unreadCirculars: circulars.filter((item) => !item.read).length,
    };
  },
  'GET /circulars/detail': (_body, params): Circular => {
    requireProfile();
    return findCircular(params.id);
  },
  'POST /circulars/read': (body) => {
    requireProfile();
    findCircular((body as MarkCircularReadBody).id).read = true;
    return { ok: true };
  },
  'POST /circulars/answer': (body) => {
    requireProfile('parent');
    const { id, answer } = body as AnswerCircularBody;
    const circular = findCircular(id);
    if (!circular.question) throw new MockHttpError(422, 'This circular has no question.');
    if (!circular.question.options.includes(answer)) throw new MockHttpError(422, 'Choose one of the options.');
    circular.question.answer = answer;
    circular.question.answeredAt = nowIso();
    circular.read = true;
    circular.tag = { label: 'Answered', tone: 'success' };
    db.notifications.forEach((n) => {
      if (n.link?.id === id) n.read = true;
    });
    return { ok: true };
  },
  'GET /chat/thread': (_body, params): ChatThread => {
    requireProfile('parent');
    return findThread(params.id);
  },
  'POST /chat/send': (body) => {
    requireProfile('parent');
    const { threadId, text } = body as SendMessageBody;
    if (text.trim().length === 0) throw new MockHttpError(422, 'Write a message first.');
    if (text.length > 1000) throw new MockHttpError(422, 'Keep the message under 1,000 characters.');
    addMessage(threadId, 'me', text.trim());
    queueAutoReply(threadId);
    return { ok: true };
  },
};
