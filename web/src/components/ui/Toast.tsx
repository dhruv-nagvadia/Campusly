import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useCallback, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { toastAdded, toastRemoved, type ToastTone } from '@/features/ui/uiSlice';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';
import styles from './Toast.module.css';

const ICONS = { success: CheckCircle2, info: Info, warning: AlertTriangle, danger: XCircle } as const;
const AUTO_DISMISS_MS = 5000;

/** `const toast = useToast(); toast('Your choices are saved')`. Shows a result, never carries an action. */
export function useToast() {
  const dispatch = useAppDispatch();
  return useCallback((message: string, tone: ToastTone = 'success') => dispatch(toastAdded(message, tone)), [dispatch]);
}

function ToastItem({ id, tone, message }: { id: string; tone: ToastTone; message: string }) {
  const dispatch = useAppDispatch();
  const Icon = ICONS[tone];
  useEffect(() => {
    const t = setTimeout(() => dispatch(toastRemoved(id)), AUTO_DISMISS_MS);
    return () => clearTimeout(t);
  }, [dispatch, id]);
  return (
    <div className={cn(styles.toast, styles[tone])} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon size={20} aria-hidden="true" className={styles.icon} />
      <span className={styles.message}>{message}</span>
      <IconButton label="Dismiss" icon={<X size={16} />} size="sm" onClick={() => dispatch(toastRemoved(id))} />
    </div>
  );
}

/** Mount once at the app root. */
export function ToastHost() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  return (
    <div className={styles.host} aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} {...t} />
      ))}
    </div>
  );
}
