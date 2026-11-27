import { Lock, SearchX } from 'lucide-react';
import type { ReactNode } from 'react';
import { isApiError } from '@/api/dto/common';
import { QueryState } from '@/components/layout/QueryState';
import { EmptyState } from '@/components/ui';
import { RESULTS_ERRORS, RESULTS_TEXTS } from '@/domain/results';

interface Props {
  loading: boolean;
  error: unknown;
  retry: () => void;
  lines?: number;
  /** A button or link under the "you cannot see this page" text. */
  deniedActions?: ReactNode;
  children: ReactNode;
}

/**
 * QueryState plus the answers a results page can get that are not "try again": 403 (the page's own sentence: not your class, no permission) and 404
 * ("We could not find that.", the same words for missing and not allowed).
 */
export function ResultsQueryState({ loading, error, retry, lines = 8, deniedActions, children }: Props) {
  if (!loading && isApiError(error) && error.status === 403) {
    return <EmptyState icon={Lock} title={error.data.message || RESULTS_TEXTS.denied} tone="warning" actions={deniedActions} />;
  }
  if (!loading && isApiError(error) && error.status === 404) {
    return <EmptyState icon={SearchX} title={RESULTS_ERRORS.NOT_FOUND.message} actions={deniedActions} />;
  }
  return (
    <QueryState loading={loading} error={error} retry={retry} lines={lines}>
      {children}
    </QueryState>
  );
}

/** True when the failure is a 403 or a 404: the page then hides its header actions. */
export const isRefused = (error: unknown): boolean => isApiError(error) && (error.status === 403 || error.status === 404);
