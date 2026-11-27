import { RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '@/api/dto/common';
import { Alert, Button, Skeleton } from '@/components/ui';

interface QueryStateProps {
  loading: boolean;
  error: unknown;
  retry: () => void;
  /** Rows of skeleton while loading. */
  lines?: number;
  children: ReactNode;
}

/** Loading skeleton, then an error with Retry, then the screen. Every Trust screen starts with it. */
export function QueryState({ loading, error, retry, lines = 6, children }: QueryStateProps) {
  if (loading) return <Skeleton lines={lines} />;
  if (error) {
    return (
      <Alert
        tone="danger"
        title="We could not load this"
        action={
          <Button variant="secondary" size="sm" iconLeft={<RotateCw size={14} aria-hidden="true" />} onClick={retry}>
            Try again
          </Button>
        }
      >
        {errorMessage(error)}
      </Alert>
    );
  }
  return <>{children}</>;
}
