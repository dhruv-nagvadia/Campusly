import { X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';
import { Overlay } from './Overlay';
import styles from './Modal.module.css';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons, right-aligned. Put the primary action last. */
  footer?: ReactNode;
  size?: 'sm' | 'md';
  locked?: boolean;
}

/** Centered dialog for confirmations and short forms. Destructive confirms name the object and the effect. */
export function Modal({ open, onClose, title, description, children, footer, size = 'sm', locked }: ModalProps) {
  const titleId = useId();
  const descId = useId();
  if (!open) return null;
  return (
    <Overlay onClose={onClose} locked={locked} align="center" labelledBy={titleId} describedBy={description ? descId : undefined}>
      <div className={cn(styles.modal, styles[size])}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <IconButton label="Close" icon={<X size={20} />} onClick={onClose} disabled={locked} size="sm" />
        </header>
        <div className={styles.body}>
          {description && (
            <p id={descId} className={styles.description}>
              {description}
            </p>
          )}
          {children}
        </div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </Overlay>
  );
}
