import type { ReactNode } from 'react';
import styles from './KeyValueList.module.css';

export interface KeyValueItem {
  label: string;
  value: ReactNode;
}

/** Read-only label and value pairs (profile cards, review summaries). Empty values show a dash. */
export function KeyValueList({ items }: { items: KeyValueItem[] }) {
  return (
    <dl className={styles.list}>
      {items.map((item) => (
        <div key={item.label} className={styles.row}>
          <dt className={styles.label}>{item.label}</dt>
          <dd className={styles.value}>{item.value === '' || item.value == null ? '-' : item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
