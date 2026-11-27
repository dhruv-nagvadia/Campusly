import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import styles from './Tabs.module.css';

export interface TabItem {
  id: string;
  label: string;
  /** Small count after the label, e.g. documents missing. */
  count?: number;
  hidden?: boolean;
}

interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}

/** Tab strip. The panel content is rendered by the page: give it `role="tabpanel"` and `aria-labelledby={tabId(...)}`. */
export function Tabs({ items, value, onChange, label }: TabsProps) {
  const base = useId();
  const list = useRef<HTMLDivElement>(null);
  // On a narrow screen the strip scrolls sideways: keep the selected tab in view (the strip only, never the page).
  useEffect(() => {
    const strip = list.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!strip || !tab) return;
    if (tab.offsetLeft < strip.scrollLeft || tab.offsetLeft + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = tab.offsetLeft - strip.clientWidth / 2 + tab.offsetWidth / 2;
  }, [value]);
  const visible = items.filter((i) => !i.hidden);
  const move = (e: KeyboardEvent, idx: number) => {
    const next = e.key === 'ArrowRight' ? idx + 1 : e.key === 'ArrowLeft' ? idx - 1 : null;
    if (next === null) return;
    const target = visible[(next + visible.length) % visible.length];
    if (target) onChange(target.id);
  };
  return (
    <div ref={list} role="tablist" aria-label={label} className={styles.list}>
      {visible.map((item, idx) => {
        const selected = item.id === value;
        return (
          <button
            key={item.id}
            id={`${base}-${item.id}`}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={cn(styles.tab, selected && styles.selected)}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => move(e, idx)}
          >
            {item.label}
            {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
