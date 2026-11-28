import { MockHttpError } from '@/mock/mockError';
import { authRoutes } from '@/mock/routes/auth';
import { diaryRoutes } from '@/mock/routes/diary';
import { feesRoutes } from '@/mock/routes/fees';
import { homeRoutes } from '@/mock/routes/home';
import { messagesRoutes } from '@/mock/routes/messages';
import { schoolRoutes } from '@/mock/routes/school';
import type { MockHandler, MockRequest } from '@/mock/types';

const routes: Record<string, MockHandler> = {
  ...authRoutes,
  ...homeRoutes,
  ...feesRoutes,
  ...diaryRoutes,
  ...messagesRoutes,
  ...schoolRoutes,
};

export const handleRequest = (request: MockRequest): unknown => {
  const key = `${request.method ?? 'GET'} ${request.url}`;
  const handler = routes[key];
  if (!handler) throw new MockHttpError(404, `No mock route for ${key}`);
  return handler(request.body, request.params ?? {});
};
