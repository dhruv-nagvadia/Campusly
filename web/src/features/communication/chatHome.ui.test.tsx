import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AuthResult, OtpChallengeDto, WorkspaceDto } from '@/api/dto/auth';
import { createAppStore } from '@/app/store';
import { getDb, handleMockRequest, setMockLatency, useFreshMockDb } from '@/mock';
import { pinWorkingDay } from '@/test/pinWorkingDay';
import { ParentChatHomeCard } from './parts/ParentChatHomeCard';
import { TeacherChatHomeCard } from './parts/TeacherChatHomeCard';

/** Flow 14a-4: the Home cards "Chat (n)" (parent) and "Parent chats" (teacher), rendered against the simulated server. */

pinWorkingDay();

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
  return createAppStore({ session: { token: auth.data.token, data: session, endedReason: null } });
}

const nirav = () => signIn('9825070001', (w) => w.roleKey === 'parent');
const isha = () => signIn('9825050001', (w) => w.roleKey === 'teacher' && w.school?.id === 'sch_bop');

function show(store: ReturnType<typeof createAppStore>, element: ReactNode) {
  const router = createMemoryRouter([{ path: '/', element }], { initialEntries: ['/'] });
  return render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
}

describe('Chat cards on Home', () => {
  it('shows a parent the unread count and a link to the chat list', async () => {
    show(await nirav(), <ParentChatHomeCard />);
    expect(await screen.findByRole('heading', { name: /^Chat \([1-9]\d*\)$/ })).toBeInTheDocument();
    expect(screen.getByText(/unread messages? in \d+ chats?\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read messages' })).toHaveAttribute('href', '/parent/chat');
  });

  it('says so when the school has switched chat off', async () => {
    const db = getDb();
    const rec = db.communicationRules.find((r) => r.schoolId === 'sch_bop');
    if (rec) rec.rules = { ...rec.rules, chatOn: false };
    else throw new Error('rules record missing');
    show(await nirav(), <ParentChatHomeCard />);
    expect(await screen.findByText('Chat is switched off by the school.')).toBeInTheDocument();
  });

  it('shows a teacher the card Parent chats with a link to the teacher chat page, and a parent no teacher card', async () => {
    show(await isha(), <TeacherChatHomeCard />);
    expect(await screen.findByRole('heading', { name: 'Parent chats' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /^(Read messages|Open chat)$/ })).toHaveAttribute('href', '/schools/sch_bop/chats');
  });

  it('draws no teacher card for a parent', async () => {
    show(await nirav(), <TeacherChatHomeCard />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('heading', { name: 'Parent chats' })).not.toBeInTheDocument();
  });
});
