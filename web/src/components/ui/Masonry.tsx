import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import styles from './Masonry.module.css';

/**
 * Cards of different heights packed without gaps: a CSS grid with tiny rows where each card spans as many rows as its
 * height needs, so the next card moves up under the shortest one. Order stays left to right, top to bottom.
 * Children that are wrappers with `display: contents` (a part that renders several cards) are looked through.
 * Without ResizeObserver (old browsers, tests) it stays a plain grid with equal rows, which is still correct.
 */
export function Masonry({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || typeof ResizeObserver === 'undefined') return;

    const items = (): HTMLElement[] => {
      const out: HTMLElement[] = [];
      const walk = (el: Element) => {
        for (const child of Array.from(el.children)) {
          if (!(child instanceof HTMLElement)) continue;
          if (getComputedStyle(child).display === 'contents') walk(child);
          else out.push(child);
        }
      };
      walk(root);
      return out;
    };

    let frame = 0;
    const layout = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const css = getComputedStyle(root);
        const row = parseFloat(css.gridAutoRows) || 1;
        const gap = parseFloat(css.rowGap) || 0;
        for (const el of items()) {
          const h = el.getBoundingClientRect().height;
          el.style.setProperty('grid-row-end', `span ${Math.max(1, Math.ceil((h + gap) / (row + gap)))}`);
        }
      });
    };

    const resize = new ResizeObserver(layout);
    const watch = () => {
      resize.disconnect();
      resize.observe(root);
      for (const el of items()) resize.observe(el);
      layout();
    };
    // Cards load on their own; a card appearing, leaving or swapping its body re-measures the wall.
    const mutations = new MutationObserver(watch);
    mutations.observe(root, { childList: true, subtree: true });
    root.dataset.masonry = 'on';
    watch();
    return () => {
      resize.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      delete root.dataset.masonry;
    };
  }, []);

  return (
    <div ref={ref} className={cn(styles.wall, className)}>
      {children}
    </div>
  );
}
