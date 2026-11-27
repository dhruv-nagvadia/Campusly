import { Link, useNavigate } from 'react-router-dom';
import type { CircularRowDto } from '@/api/dto/communication';
import { Button, DataTable, type Column } from '@/components/ui';
import styles from '../circulars.module.css';
import { audienceCountText, ChannelIcons, CircularChips, ReadBar, whenText } from './CircularUi';
import { FormBrief } from './FormBrief';

interface ListProps {
  schoolId: string;
  rows: CircularRowDto[];
  caption: string;
}

/** The rows of the circulars list: a card each below a wide container, a table from it. */
export function CircularList({ schoolId, rows, caption }: ListProps) {
  const navigate = useNavigate();
  const open = (id: string) => `/schools/${schoolId}/circulars/${id}`;

  const columns: Column<CircularRowDto>[] = [
    { key: 'when', header: 'Date and time', cell: (r) => whenText(r.at) },
    {
      key: 'title',
      header: 'Title',
      cell: (r) => (
        <span className={styles.cell}>
          <Link className={styles.titleLink} to={open(r.id)} onClick={(e) => e.stopPropagation()}>
            {r.title}
          </Link>
          <span className={styles.small}>{r.number}</span>
        </span>
      ),
    },
    {
      key: 'audience',
      header: 'Audience',
      cell: (r) => (
        <span className={styles.cell}>
          <span>{r.audienceLabel}</span>
          <span className={styles.small}>{audienceCountText(r)}</span>
        </span>
      ),
    },
    {
      key: 'sender',
      header: 'Sender',
      cell: (r) => (
        <span className={styles.cell}>
          <span>{r.sender.name}</span>
          <span className={styles.small}>{r.sender.role}</span>
        </span>
      ),
    },
    { key: 'channels', header: 'Channels', cell: (r) => <ChannelIcons channels={r.channels} /> },
    { key: 'read', header: 'Read', cell: (r) => <ReadBar percent={r.readPercent} readCount={r.readCount} /> },
    ...(rows.some((r) => r.form) ? [{ key: 'answers', header: 'Answers', cell: (r: CircularRowDto) => <FormBrief row={r} schoolId={schoolId} /> }] : []),
    { key: 'status', header: 'Status', cell: (r) => <CircularChips row={r} /> },
  ];

  return (
    <div className={styles.switcher}>
      <div className={styles.tableWide}>
        <DataTable caption={caption} columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={(r) => navigate(open(r.id))} />
      </div>
      <ul className={`${styles.cards} ${styles.cardsNarrow}`} aria-label={caption}>
        {rows.map((r) => (
          <li key={r.id} className={styles.card}>
            <div className={styles.cardHead}>
              <Link className={styles.titleLink} to={open(r.id)}>
                {r.title}
              </Link>
              <span className={styles.small}>{`${r.number} · ${whenText(r.at)}`}</span>
            </div>
            <CircularChips row={r} />
            <p className={styles.body}>{`${r.audienceLabel} · ${audienceCountText(r)}`}</p>
            <p className={styles.small}>{`${r.sender.name}, ${r.sender.role}`}</p>
            <ChannelIcons channels={r.channels} />
            <ReadBar percent={r.readPercent} readCount={r.readCount} />
            {r.form && <FormBrief row={r} schoolId={schoolId} />}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PagerProps {
  page: number;
  pages: number;
  total: number;
  noun: string;
  onPage: (page: number) => void;
}

/** "Page 2 of 5 · 48 circulars" with Previous page and Next page. */
export function CircularPager({ page, pages, total, noun, onPage }: PagerProps) {
  if (total === 0) return null;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <span className={styles.small}>{`Page ${page} of ${pages} · ${total} ${noun}`}</span>
      <span className={styles.pagerButtons}>
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous page
        </Button>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next page
        </Button>
      </span>
    </nav>
  );
}
