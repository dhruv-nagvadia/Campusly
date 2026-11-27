import { X } from 'lucide-react';
import { useEffect, useId, useState, type MouseEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, IconButton } from './Button';
import { Modal } from './Modal';
import { Overlay } from './Overlay';
import styles from './Drawer.module.css';

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  /** Pinned to the bottom: Cancel on the left of Save. */
  footer?: ReactNode;
  size?: 'md' | 'lg';
  locked?: boolean;
  /**
   * Ask before closing when something was typed or chosen in a form of this panel. On by default;
   * a panel that only shows information has no form and is never asked. Pass `false` to switch it off.
   */
  confirmClose?: boolean;
}

/**
 * Right-side panel for create and edit forms (480 wide, or 640 for wide forms).
 * Leaving with the Close button, a click on the dark area, Escape or the footer Cancel button asks
 * "Discard your changes?" once the user has changed a field. Saving closes without asking.
 */
export function Drawer({ open, onClose, title, subtitle, children, footer, size = 'md', locked, confirmClose = true }: DrawerProps) {
  const titleId = useId();
  const [changed, setChanged] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!open) {
      setChanged(false);
      setAsking(false);
    }
  }, [open]);

  if (!open) return null;

  const mustAsk = confirmClose && changed && !locked;
  const requestClose = () => (mustAsk ? setAsking(true) : onClose());

  // Only fields inside a form count; a search box or a filter beside the form does not.
  const onFieldChange = (e: { target: EventTarget }) => {
    if ((e.target as HTMLElement).closest?.('form')) setChanged(true);
  };

  // Cancel in the footer is the consumer's own button; catch it before its onClick so it asks too.
  const onFooterClick = (e: MouseEvent<HTMLElement>) => {
    if (!mustAsk) return;
    const button = (e.target as HTMLElement).closest('button');
    if (button && button.type !== 'submit' && button.textContent?.trim().toLowerCase() === 'cancel') {
      e.preventDefault();
      e.stopPropagation();
      setAsking(true);
    }
  };

  return (
    <>
      <Overlay onClose={requestClose} locked={locked} align="right" labelledBy={titleId}>
        <div className={cn(styles.drawer, styles[size])}>
          <header className={styles.header}>
            <div>
              <h2 id={titleId} className={styles.title}>
                {title}
              </h2>
              {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
            </div>
            <IconButton label="Close" icon={<X size={20} />} onClick={requestClose} disabled={locked} size="sm" />
          </header>
          <div className={styles.body} onChangeCapture={onFieldChange}>
            {children}
          </div>
          {footer && (
            <footer className={styles.footer} onClickCapture={onFooterClick}>
              {footer}
            </footer>
          )}
        </div>
      </Overlay>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title="Discard your changes?"
        description="You have changes that are not saved. If you close now, they are lost."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              Keep editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setAsking(false);
                onClose();
              }}
            >
              Discard changes
            </Button>
          </>
        }
      />
    </>
  );
}
