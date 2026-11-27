export type ViewStatus = 'loading' | 'error' | 'empty';

export interface StateViewProps {
  status: ViewStatus;
  message?: string;
  onRetry?: () => void;
}
