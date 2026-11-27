import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui';
import styles from '../marksBoard.module.css';

export interface MarksMenuItem {
  key: string;
  label: string;
  disabled?: boolean;
  onSelect: () => void;
}

/** A small button with a list of choices under it (the Export menu of b1). Escape and a click outside close it. */
export function MarksMenu({ label, icon, items, disabled, loading }: { label: string; icon?: ReactNode; items: MarksMenuItem[]; disabled?: boolean; loading?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        ref.current?.querySelector<HTMLElement>('button')?.focus();
      }
    };
    const away = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('mousedown', away);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('mousedown', away);
    };
  }, [open]);
  return (
    <div ref={ref} className={styles.menu}>
      <Button variant="secondary" iconLeft={icon} iconRight={<ChevronDown size={16} aria-hidden="true" />} disabled={disabled} loading={loading} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {label}
      </Button>
      {open && (
        <ul className={styles.menuList} role="menu" aria-label={label}>
          {items.map((i) => (
            <li key={i.key} role="none">
              <button
                type="button"
                role="menuitem"
                className={styles.menuItem}
                disabled={i.disabled}
                onClick={() => {
                  setOpen(false);
                  i.onSelect();
                }}
              >
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
