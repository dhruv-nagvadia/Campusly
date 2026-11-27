import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './Overlay.module.css';

interface OverlayProps {
  onClose: () => void;
  /** Block closing by scrim click and Escape (used while a request is running). */
  locked?: boolean;
  align: 'center' | 'right';
  labelledBy: string;
  describedBy?: string;
  children: ReactNode;
}

/** Open overlays, last is on top. A dialog opened over a drawer answers Escape and Tab; the drawer waits. */
const openOverlays: object[] = [];

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Shared behaviour of Modal and Drawer: portal, scrim, Escape to close, focus moves in and is
 * trapped, focus returns to the opener on close, page scroll locked.
 */
export function Overlay({ onClose, locked, align, labelledBy, describedBy, children }: OverlayProps) {
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const me = {};
    openOverlays.push(me);
    const el = panel.current;
    const first = el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? el)?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (openOverlays[openOverlays.length - 1] !== me) return;
      if (e.key === 'Escape' && !locked) {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab' && el) {
        const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
        if (items.length === 0) return;
        const firstItem = items[0] as HTMLElement;
        const lastItem = items[items.length - 1] as HTMLElement;
        if (e.shiftKey && document.activeElement === firstItem) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && document.activeElement === lastItem) {
          e.preventDefault();
          firstItem.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openOverlays.splice(openOverlays.indexOf(me), 1);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, [locked]);

  return createPortal(
    <div className={`${styles.scrim} ${styles[align]}`} onMouseDown={(e) => e.target === e.currentTarget && !locked && onClose()}>
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} tabIndex={-1} className={styles.panel}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
