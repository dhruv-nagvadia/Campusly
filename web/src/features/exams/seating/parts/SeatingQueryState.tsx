import { Lock, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';

/**
 * QueryState plus the two answers these pages can get that are not "try again": 403 (the role may not see seating or duties; the Trustee gets its own
 * sentence from the server) and 404 (the exam or the sitting is gone or is not the caller's to see).
 */
export function SeatingQueryState({ loading, error, retry, lines = 8, children }: { loading: boolean; error: unknown; retry: () => void; lines?: number; children: ReactNode }) {
  if (!loading && isApiError(error) && error.status === 403) {
    return (
      <EmptyState icon={Lock} title={error.data.message || SEATING_TEXTS.denied} tone="warning">
        {error.data.code === 'NOT_ALLOWED' ? 'Ask the Principal if you need to work with seating or duties.' : errorMessage(error)}
      </EmptyState>
    );
  }
  if (!loading && isApiError(error) && error.status === 404) {
    return (
      <EmptyState icon={SearchX} title="We could not find this">
        {errorMessage(error)}
      </EmptyState>
    );
  }
  return (
    <QueryState loading={loading} error={error} retry={retry} lines={lines}>
      {children}
    </QueryState>
  );
}

/** True when the failure is a 403: the page then shows a plain header and no buttons. */
export const refused = (error: unknown): boolean => isApiError(error) && error.status === 403;
