import { useEffect, useState } from 'react';

/** Seconds left until `endAt` (epoch ms), ticking every second. 0 when done or `endAt` is null. */
export function useCountdown(endAt: number | null): number {
  const calc = () => (endAt === null ? 0 : Math.max(0, Math.ceil((endAt - Date.now()) / 1000)));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    if (endAt === null) return;
    const t = setInterval(() => {
      const next = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endAt]);
  return left;
}

/** Sets the browser tab title for the page. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} · Campusly`;
    return () => {
      document.title = prev;
    };
  }, [title]);
}

/** True while the media query matches ("(min-width: 1024px)"). False where matchMedia is missing (tests, old browsers). */
export function useMediaQuery(query: string): boolean {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}
