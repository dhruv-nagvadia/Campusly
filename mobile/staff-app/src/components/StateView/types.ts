import type { IconName } from '@/utils/types';

export type ViewStatus = 'loading' | 'error' | 'empty';

export interface StateViewProps {
  status: ViewStatus;
  title?: string;
  message?: string;
  icon?: IconName;
  onRetry?: () => void;
  /** Inside a scrolling page: no full-height centring. */
  inline?: boolean;
}
