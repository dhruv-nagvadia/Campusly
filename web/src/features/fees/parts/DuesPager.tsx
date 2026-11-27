import { Button } from '@/components/ui';
import styles from '../dues.module.css';

interface DuesPagerProps {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
}

/** "Showing 1 to 25 of 60 children" with Previous and Next. Hidden when there is nothing to show. */
export function DuesPager({ page, pageSize, total, noun, onPage }: DuesPagerProps) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const text = from > total ? `${total} ${noun}` : `Showing ${from} to ${to} of ${total} ${noun}`;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <span>{text}</span>
      <span className={styles.pagerButtons}>
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" size="sm" disabled={to >= total} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </span>
    </nav>
  );
}
