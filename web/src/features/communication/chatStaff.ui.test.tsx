import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import type { ChatStartResultDto, TeacherChatStudentsDto } from '@/api/dto/chat';
import { createAppStore } from '@/app/store';
import { ToastHost } from '@/components/ui';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { ChatOversightPage } from './pages/ChatOversightPage';
import { CommunicationRulesPage } from './pages/CommunicationRulesPage';
import { TeacherChatPage } from './pages/TeacherChatPage';

/** Flow 14a-4 staff screens (a19 teacher chat, a20 chat oversight, the Parent chat card of a4) rendered against the simulated server. */

pinWorkingDay();

// The rules page uses a data router (leave guard). Its navigations build a `Request` with jsdom's AbortSignal, which Node's own `Request` refuses: drop the signal for this file.
const NodeRequest = globalThis.Request;
globalThis.Request = class extends NodeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    if (init?.signal) {
      const { signal: _signal, ...rest } = init;
      super(input, rest);
    } else super(input, init);
  }
} as typeof Request;
afterAll(() => {
  globalThis.Request = NodeRequest;
});

const S = '/schools/sch_bop';

beforeEach(() => {
  setMockLatency(0, 0);
  useFreshMockDb();
});

const lastOtp = () => /^(\d{6})/.exec(getDb().outbox.find((m) => m.channel === 'sms')?.body ?? '')?.[1] ?? '';

async function signIn(mobile: string, pick: (w: WorkspaceDto) => boolean) {
  const ch = (await handleMockRequest({ method: 'POST', url: '/auth/otp/request', body: { mobile } })) as { data: OtpChallengeDto };
  const auth = (await handleMockRequest({ method: 'POST', url: '/auth/otp/verify', body: { challengeId: ch.data.challengeId, otp: lastOtp() } })) as { data: AuthResult };
  const ws = auth.data.session.workspaces.find(pick);
  if (!ws) throw new Error('workspace not found');
  let session = auth.data.session;
  if (session.activeWorkspaceId !== ws.id) {
    const res = (await handleMockRequest({ method: 'POST', url: '/auth/session/workspace', token: auth.data.token, body: { workspaceId: ws.id } })) as { data: { session?: typeof session } };
    session = res.data.session ?? { ...session, activeWorkspaceId: ws.id };
  }
  return { token: auth.data.token, store: createAppStore({ session: { token: auth.data.token, data: session, endedReason: null } }) };
}

const school = (roleKey: string) => (w: WorkspaceDto) => w.roleKey === roleKey && w.school?.id === 'sch_bop';
const kiran = () => signIn('9825030001', school('principal'));
const isha = () => signIn('9825050001', school('teacher')); // class teacher of 5-A

function show(store: ReturnType<typeof createAppStore>, path: string, routePath: string, element: ReactNode) {
  // The teacher page serves the list and a thread: both routes lead to it.
  const paths = routePath === '/schools/:schoolId/chats' || routePath === '/schools/:schoolId/chats/:threadId' ? ['/schools/:schoolId/chats', '/schools/:schoolId/chats/:threadId'] : [routePath];
  const router = createMemoryRouter(
    paths.map((p) => ({ path: p, element })),
    { initialEntries: [path] },
  );
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
    </Provider>,
  );
}

/** Isha writes to the parents of the first child she can reach, through the server, so the leaders have a chat to look at. */
async function startChat(token: string, text: string) {
  const list = (await handleMockRequest({ method: 'GET', url: `${S}/chats/students`, token })) as { data: TeacherChatStudentsDto };
  const child = list.data.items.find((c) => c.canStart);
  if (!child) throw new Error('no child can be written to');
  const res = (await handleMockRequest({ method: 'POST', url: `${S}/chats/start`, token, body: { studentId: child.student.id, text, clientRequestId: `req_${text}` } })) as { data: ChatStartResultDto };
  return { child, thread: res.data.thread };
}

describe('Chat oversight (a20)', () => {
  it('lists chats without text, asks why before opening, then shows the messages and closes and reopens the chat', async () => {
    const user = userEvent.setup();
    const teacher = await isha();
    const { child, thread } = await startChat(teacher.token, 'Aarav did well in the reading task this week.');
    const { store } = await kiran();
    show(store, `${S}/communication/chats`, '/schools/:schoolId/communication/chats', <ChatOversightPage />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Chat oversight' })).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Chats at a glance' })).toBeInTheDocument();
    // the list names people and counts, never what was written
    expect(screen.queryByText(/reading task/)).not.toBeInTheDocument();
    const open = (await screen.findAllByRole('button', { name: new RegExp(`Open the chat of ${child.student.name}`) }))[0]!;
    await user.click(open);

    // the reason comes first, and it is checked before sending
    expect(await screen.findByRole('dialog', { name: 'Why are you opening this chat?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open chat' }));
    expect(await screen.findByText('Write at least 5 characters.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Checking after a parent call');
    await user.click(screen.getByRole('button', { name: 'Open chat' }));

    expect(await screen.findByText(/reading task/)).toBeInTheDocument();
    expect(screen.getByText('Who has opened this chat')).toBeInTheDocument();
    expect(getDb().chatAccess.some((a) => a.threadId === thread.id && a.action === 'opened')).toBe(true);

    // close with a reason
    await user.click(screen.getByRole('button', { name: 'Close chat' }));
    expect(await screen.findByText('Both sides will see that the school closed this chat. They will not see your reason.')).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: 'Close this chat?' })).getByRole('button', { name: 'Close chat' }));
    expect(await screen.findByText('Write at least 5 characters.')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /Reason/ }), 'Language to be discussed with the parents');
    await user.click(within(screen.getByRole('dialog', { name: 'Close this chat?' })).getByRole('button', { name: 'Close chat' }));
    expect(await screen.findByRole('button', { name: 'Reopen chat' })).toBeInTheDocument();
    expect(getDb().chatThreads.find((t) => t.id === thread.id)?.closed).toBeTruthy();

    // reopen
    await user.click(screen.getByRole('button', { name: 'Reopen chat' }));
    await user.type(await screen.findByRole('textbox', { name: /Reason/ }), 'Parents have spoken to the teacher');
    await user.click(within(screen.getByRole('dialog', { name: 'Reopen this chat?' })).getByRole('button', { name: 'Reopen chat' }));
    expect(await screen.findByRole('button', { name: 'Close chat' })).toBeInTheDocument();
  });

  it('shows the access log to the Principal, with every opening', async () => {
    const user = userEvent.setup();
    const teacher = await isha();
    const { thread } = await startChat(teacher.token, 'A short note about the school trip.');
    const { store, token } = await kiran();
    await handleMockRequest({ method: 'POST', url: `${S}/communication/chats/${thread.id}/open`, token, body: { reason: 'Looking at a complaint' } });
    show(store, `${S}/communication/chats`, '/schools/:schoolId/communication/chats', <ChatOversightPage />);
    await user.click(await screen.findByRole('button', { name: 'Access log' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Chat oversight' })).toBeInTheDocument();
    expect((await screen.findAllByText('Looking at a complaint')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Download CSV' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to chats' }));
    expect(await screen.findByRole('list', { name: 'Chats at a glance' })).toBeInTheDocument();
  });

  it('tells a teacher that the page is not for them', async () => {
    const { store } = await isha();
    show(store, `${S}/communication/chats`, '/schools/:schoolId/communication/chats', <ChatOversightPage />);
    expect(await screen.findByText('You cannot see this page.')).toBeInTheDocument();
  });
});

describe('Chat with parents (a19)', () => {
  it('starts a chat from the picker, opens the thread and sends a second message', async () => {
    const user = userEvent.setup();
    const { store } = await isha();
    show(store, `${S}/chats`, '/schools/:schoolId/chats', <TeacherChatPage />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Chat with parents' })).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'New message' }));
    expect(await screen.findByRole('searchbox', { name: 'Find a child' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Children you teach' });
    const write = within(list).getAllByRole('button').find((b) => !b.hasAttribute('disabled') && b.textContent === 'Write');
    if (!write) throw new Error('no child to write about');
    await user.click(write);

    // an empty message is refused before it is sent
    await user.click(await screen.findByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Write a message')).toBeInTheDocument();
    const before = getDb().chatThreads.length;
    await user.type(screen.getByRole('textbox', { name: /^Message/ }), 'Good morning. Please send the reading log tomorrow.');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText(/Please send the reading log tomorrow/)).toBeInTheDocument();
    expect(getDb().chatThreads.length).toBe(before + 1);
    await user.type(await screen.findByRole('textbox', { name: /^Message/ }), 'Thank you for the quick reply.');
    await user.click(screen.getByRole('button', { name: /^Send/ }));
    await waitFor(() => expect(getDb().chatThreads.some((t) => t.messages.some((m) => m.text === 'Thank you for the quick reply.'))).toBe(true));
    expect((await screen.findAllByText(/Thank you for the quick reply/)).length).toBeGreaterThan(0);
  });

  it('refuses a phone number under the box and keeps the dialog open', async () => {
    const user = userEvent.setup();
    const { store } = await isha();
    show(store, `${S}/chats`, '/schools/:schoolId/chats', <TeacherChatPage />);
    await user.click(await screen.findByRole('button', { name: 'New message' }));
    const list = await screen.findByRole('list', { name: 'Children you teach' });
    const write = within(list).getAllByRole('button').find((b) => !b.hasAttribute('disabled') && b.textContent === 'Write');
    if (!write) throw new Error('no child to write about');
    await user.click(write);
    await user.type(await screen.findByRole('textbox', { name: /^Message/ }), 'Call me on 9876543210 please');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText(/Phone numbers cannot be sent in chat/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Message/ })).toBeInTheDocument();
  });

  it('shows an existing thread with the guardian names and no number', async () => {
    const teacher = await isha();
    const { thread } = await startChat(teacher.token, 'Please check the diary tonight.');
    show(teacher.store, `${S}/chats/${thread.id}`, '/schools/:schoolId/chats/:threadId', <TeacherChatPage />);
    expect(await screen.findByText(/Please check the diary tonight/)).toBeInTheDocument();
    expect(screen.getAllByText(new RegExp(thread.other.name)).length).toBeGreaterThan(0);
    expect(document.body.textContent ?? '').not.toMatch(/\d{10}/);
  });
});

describe('Parent chat card (a4)', () => {
  it('lets the Principal switch chat off after a confirmation and checks the reply hours', async () => {
    const user = userEvent.setup();
    const { store } = await kiran();
    show(store, `${S}/communication/rules`, '/schools/:schoolId/communication/rules', <CommunicationRulesPage />);
    const sw = await screen.findByRole('switch', { name: 'Chat is on' });
    expect(sw).toBeChecked();
    await user.click(sw);
    expect(await screen.findByText(/Parents and teachers will not be able to send messages until you switch chat on again/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Switch chat off' }));
    expect(screen.getByRole('switch', { name: 'Chat is on' })).not.toBeChecked();
    expect(screen.getByText(/Chat is switched off\. Nobody can send a message/)).toBeInTheDocument();

    const to = screen.getByRole('textbox', { name: /Teachers usually reply until/ });
    await user.clear(to);
    await user.type(to, '08:00');
    await user.click(screen.getByRole('button', { name: 'Save rules' }));
    expect(await screen.findByText('Reply hours need two different times.')).toBeInTheDocument();
  });
});
