import type { ChatMessage, ChatThread } from '@/redux/api/chat/types';
import type { HomeworkItem, HomeworkStudentStatus } from '@/redux/api/homework/types';
import type { LeaveBalance, LeaveRequest, PunchDay } from '@/redux/api/me/types';
import type { RiderStatus } from '@/redux/api/trip/types';
import type { SessionUser } from '@/redux/api/auth/types';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Same shape as fetchBaseQuery arguments, so switching to the real server changes nothing in the API slices. */
export interface MockRequest {
  url: string;
  method?: HttpMethod;
  body?: unknown;
  params?: Record<string, string>;
}

export interface MockError {
  status: number;
  data: { message: string };
}

export type MockHandler = (body: unknown, params: Record<string, string>) => unknown;

export interface DemoAccount {
  mobile: string;
  user: SessionUser;
}

export interface ChatThreadState {
  thread: Omit<ChatThread, 'lastMessage' | 'lastAt'>;
  messages: ChatMessage[];
}

export interface HomeworkState {
  item: HomeworkItem;
  /** Status per roll number. */
  statuses: HomeworkStudentStatus[];
  submittedAt: string;
}

export interface MeState {
  shiftLabel: string;
  today: PunchDay;
  recent: PunchDay[];
  month: { present: number; late: number; leave: number; absent: number };
  balance: LeaveBalance[];
  leaves: (LeaveRequest & { approvalId: string | null })[];
}

export interface RiderState {
  id: string;
  name: string;
  classLabel: string;
  stopId: string;
  status: RiderStatus;
}
