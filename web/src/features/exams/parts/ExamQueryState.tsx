import { Lock, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState } from '@/components/ui';
import { EXAM_TEXTS } from '@/domain/exams';

/** QueryState plus the two answers an exam page can get that are not "try again": 403 (no permission) and 404 (not found or not yours to see). */
export function ExamQueryState({ loading, error, retry, lines = 8, children }: { loading: boolean; error: unknown; retry: () => void; lines?: number; children: ReactNode }) {
  if (!loading && isApiError(error) && error.status === 403) {
    return (
      <EmptyState icon={Lock} title={error.data.message || EXAM_TEXTS.denied} tone="warning">
        {error.data.code === 'NOT_ALLOWED' ? 'Ask the Principal if you need to work with exams.' : errorMessage(error)}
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

/** True when the failure is a 403: the page then hides its header actions. */
export const isDenied = (error: unknown): boolean => isApiError(error) && error.status === 403;
