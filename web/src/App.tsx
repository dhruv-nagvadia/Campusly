import { lazy, Suspense, useMemo } from 'react';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import type { AppStore } from '@/app/store';
import { createRouter } from '@/app/router';
import { ToastHost } from '@/components/ui';
import { DEMO_TOOLS } from '@/dev/enabled';

const DevTools = lazy(() => import('@/dev/DevTools'));
const DemoSms = lazy(() => import('@/dev/DemoSms'));

export function App({ store }: { store: AppStore }) {
  const router = useMemo(() => createRouter(), []);
  return (
    <Provider store={store}>
      <RouterProvider router={router} />
      <ToastHost />
      {DEMO_TOOLS && (
        <Suspense fallback={null}>
          <DevTools />
          <DemoSms />
        </Suspense>
      )}
    </Provider>
  );
}
