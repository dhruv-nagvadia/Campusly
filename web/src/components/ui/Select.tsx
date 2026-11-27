import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type KeyboardEvent, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { describedBy, Field, useFieldIds, type FieldShellProps } from './Field';
import fieldStyles from './Field.module.css';
import styles from './Select.module.css';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type SelectProps = FieldShellProps &
  Omit<ComponentProps<'select'>, 'className' | 'children'> & {
    options: SelectOption[];
    placeholder?: string;
  };

const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const subscribePointer = (notify: () => void) => {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  const mq = window.matchMedia(FINE_POINTER);
  mq.addEventListener('change', notify);
  return () => mq.removeEventListener('change', notify);
};
const finePointerNow = () => typeof window.matchMedia === 'function' && window.matchMedia(FINE_POINTER).matches;

/** True on a device with a mouse or trackpad. Phones and tablets keep the native picker, which is the best control there. */
function useFinePointer(): boolean {
  return useSyncExternalStore(subscribePointer, finePointerNow, () => false);
}

const MAX_LIST_HEIGHT = 288;
const GAP = 4;
const EDGE = 8;

interface ListPlace {
  left: number;
  minWidth: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

function placeList(anchor: HTMLElement): ListPlace {
  const r = anchor.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - GAP - EDGE;
  const above = r.top - GAP - EDGE;
  const openUp = below < 160 && above > below;
  const room = Math.max(96, Math.min(MAX_LIST_HEIGHT, openUp ? above : below));
  const left = Math.max(EDGE, Math.min(r.left, window.innerWidth - r.width - EDGE));
  return openUp
    ? { left, minWidth: r.width, maxHeight: room, bottom: window.innerHeight - r.top + GAP }
    : { left, minWidth: r.width, maxHeight: room, top: r.bottom + GAP };
}

const setNativeValue = (el: HTMLSelectElement, value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('change', { bubbles: true }));
};

/**
 * One dropdown for the whole app. The native select is always rendered, so forms, refs, `register`,
 * `value` and `onChange` work as before. With a mouse or trackpad a styled list takes over from the
 * browser's own popup (which ignores our colours in Dark mode); on touch devices the native picker stays.
 */
export function Select({ label, required, helper, error, hideLabel, className, options, placeholder, id, disabled, ref, ...select }: SelectProps) {
  const ids = useFieldIds(id);
  const custom = useFinePointer();
  const nativeRef = useRef<HTMLSelectElement | null>(null);
  const setRefs = useCallback(
    (el: HTMLSelectElement | null) => {
      nativeRef.current = el;
      const outer = ref as Ref<HTMLSelectElement> | undefined;
      if (typeof outer === 'function') outer(el);
      else if (outer) (outer as { current: HTMLSelectElement | null }).current = el;
    },
    [ref],
  );
  const described = describedBy(ids, helper, error);

  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [place, setPlace] = useState<ListPlace | null>(null);
  const [current, setCurrent] = useState<string>(() => String(select.value ?? select.defaultValue ?? ''));
  const typed = useRef({ text: '', at: 0 });

  // The native element is the truth (it also follows `register`, `reset` and `setValue`), so read it after every render.
  // No dependency list on purpose: it must run after every render, and it only sets state when the value differs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const v = nativeRef.current?.value;
    if (v !== undefined && v !== current) setCurrent(v);
  });

  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const enabled = (i: number) => i >= 0 && i < options.length && !options[i]?.disabled;
  const firstEnabled = () => options.findIndex((o) => !o.disabled);
  const lastEnabled = () => options.map((o) => !o.disabled).lastIndexOf(true);
  const step = (from: number, dir: 1 | -1) => {
    for (let i = from + dir; i >= 0 && i < options.length; i += dir) if (enabled(i)) return i;
    return from;
  };

  const close = useCallback(() => setOpen(false), []);
  const openList = () => {
    if (disabled || !wrapRef.current) return;
    setPlace(placeList(wrapRef.current));
    setActive(enabled(selectedIndex) ? selectedIndex : firstEnabled());
    setOpen(true);
  };

  const commit = (i: number) => {
    const o = options[i];
    const el = nativeRef.current;
    if (!o || o.disabled || !el) return;
    if (o.value !== el.value) setNativeValue(el, o.value);
    // A controlled parent may have refused the change; show what the element ended up with.
    setCurrent(el.value);
    close();
  };

  // Keep the list under its field while the page or a dialog scrolls, close it when the field leaves the screen.
  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const anchor = wrapRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) close();
      else setPlace(placeList(anchor));
    };
    const outside = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !listRef.current?.contains(t)) close();
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    document.addEventListener('mousedown', outside);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      document.removeEventListener('mousedown', outside);
    };
  }, [open, close]);

  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active]);

  const typeahead = (key: string): number => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > 600 ? key : t.text + key;
    t.at = now;
    const text = t.text.toLowerCase();
    const from = t.text.length === 1 ? (open ? active : selectedIndex) + 1 : (open ? active : selectedIndex);
    const order = [...options.keys()];
    const rotated = [...order.slice(Math.max(from, 0)), ...order.slice(0, Math.max(from, 0))];
    return rotated.find((i) => enabled(i) && options[i]?.label.toLowerCase().startsWith(text)) ?? -1;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const k = e.key;
    if (k === 'Escape') {
      if (open) {
        e.preventDefault();
        e.nativeEvent.stopPropagation(); // do not also close the dialog this field sits in
        close();
      }
      return;
    }
    if (k === 'Tab') {
      close();
      return;
    }
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') {
        e.preventDefault();
        openList();
      } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const hit = typeahead(k);
        if (hit >= 0) commit(hit);
      }
      return;
    }
    if (k === 'ArrowDown') setActive((a) => step(a, 1));
    else if (k === 'ArrowUp') setActive((a) => step(a, -1));
    else if (k === 'Home') setActive(firstEnabled());
    else if (k === 'End') setActive(lastEnabled());
    else if (k === 'PageDown') setActive((a) => Math.min(lastEnabled(), a + 8));
    else if (k === 'PageUp') setActive((a) => Math.max(firstEnabled(), a - 8));
    else if (k === 'Enter' || (k === ' ' && typed.current.text === '')) {
      if (enabled(active)) commit(active);
    } else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const hit = typeahead(k);
      if (hit >= 0) setActive(hit);
    } else return;
    e.preventDefault();
  };

  return (
    <Field {...ids} label={label} required={required} helper={helper} error={error} hideLabel={hideLabel} className={className}>
      <div ref={wrapRef} className={cn(fieldStyles.control, styles.wrap, !!error && fieldStyles.invalid, disabled && fieldStyles.disabled)}>
        <select
          {...select}
          ref={setRefs}
          id={custom ? undefined : ids.id}
          disabled={disabled}
          required={custom ? undefined : required}
          tabIndex={custom ? -1 : select.tabIndex}
          aria-hidden={custom || undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={custom ? undefined : described}
          className={cn(fieldStyles.input, styles.select, custom && styles.nativeHidden)}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </option>
          ))}
        </select>
        {custom ? (
          <>
            <button
              type="button"
              id={ids.id}
              role="combobox"
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
              aria-required={required || undefined}
              aria-invalid={!!error || undefined}
              aria-describedby={described}
              disabled={disabled}
              className={styles.trigger}
              onClick={() => (open ? close() : openList())}
              onKeyDown={onKeyDown}
              onBlur={close}
            >
              <span className={cn(styles.value, !selected && styles.placeholder)}>{selected ? selected.label : (placeholder ?? 'Choose one')}</span>
              <ChevronDown size={18} aria-hidden="true" className={cn(styles.chevron, open && styles.chevronOpen)} />
            </button>
            {open &&
              place &&
              createPortal(
                <ul
                  ref={listRef}
                  id={listId}
                  role="listbox"
                  aria-label={label}
                  className={styles.list}
                  style={{ left: place.left, top: place.top, bottom: place.bottom, minWidth: place.minWidth, maxHeight: place.maxHeight }}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  {options.length === 0 && <li className={cn(styles.option, styles.empty)}>No options</li>}
                  {options.map((o, i) => (
                    <li
                      key={o.value}
                      id={`${listId}-${i}`}
                      role="option"
                      data-index={i}
                      aria-selected={o.value === current}
                      aria-disabled={o.disabled || undefined}
                      className={cn(styles.option, i === active && styles.optionActive, o.value === current && styles.optionSelected, o.disabled && styles.optionDisabled)}
                      onMouseEnter={() => !o.disabled && setActive(i)}
                      onClick={() => commit(i)}
                    >
                      <span className={styles.optionLabel}>{o.label}</span>
                      {o.value === current && <Check size={16} aria-hidden="true" className={styles.tick} />}
                    </li>
                  ))}
                </ul>,
                document.body,
              )}
          </>
        ) : (
          <ChevronDown size={18} aria-hidden="true" className={styles.chevron} />
        )}
      </div>
    </Field>
  );
}
