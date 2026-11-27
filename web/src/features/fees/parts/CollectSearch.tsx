import { Search } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { CollectHitDto } from '@/api/dto/collection';
import { useFindCollectStudentsQuery } from '@/api/endpoints/collection';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Card, Skeleton, TextField } from '@/components/ui';
import { formatPaise } from '@/lib/format';
import styles from '../fees.module.css';
import collect from '../collect.module.css';

interface Props {
  schoolId: string;
  onPick: (hit: CollectHitDto) => void;
}

/** Collect fees, step 1: find a student by name, admission number or parent mobile (2 letters or more, after a short pause). */
export function CollectSearch({ schoolId, onPick }: Props) {
  const [q, setQ] = useState('');
  const [settled, setSettled] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const t = setTimeout(() => setSettled(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const term = settled.length >= 2 ? settled : '';
  const { data, isFetching, error, refetch } = useFindCollectStudentsQuery({ schoolId, q: term });
  const typed = q.trim();
  const waiting = typed.length >= 2 && (typed !== settled || isFetching);
  const hits = typed.length >= 2 && typed === settled ? (data ?? []) : [];

  // the very first call is also the role check: a role that cannot collect sees the reason instead of a search box
  if (errorCode(error) === 'NOT_ALLOWED') return <Alert tone="warning">{errorMessage(error)}</Alert>;

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const only = hits.length === 1 && !waiting ? hits[0] : undefined;
      if (only) onPick(only);
    } else if (e.key === 'ArrowDown') {
      const first = list.current?.querySelector<HTMLElement>('button');
      if (first) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  return (
    <Card icon={Search} tone="accent" title="Find a student">
      <div className={styles.stack}>
        <TextField
          label="Search"
          type="search"
          autoFocus
          autoComplete="off"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Name, admission number or parent mobile"
          prefixNode={<Search size={16} aria-hidden="true" />}
          helper="Active students of this school. Press Enter to open the only match, or the down arrow to reach the list."
        />
        <QueryState loading={false} error={error} retry={() => void refetch()}>
          <div ref={list} className={styles.stackTight}>
            {typed.length < 2 ? (
              <p className={styles.small}>Type at least 2 letters.</p>
            ) : waiting ? (
              <Skeleton lines={2} />
            ) : hits.length === 0 ? (
              <p className={styles.small}>No active student matches.</p>
            ) : (
              <>
                <p className="sr-only" role="status">{`${hits.length} student${hits.length === 1 ? '' : 's'} found`}</p>
                <ul className={styles.pickList} aria-label="Matching students">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button type="button" className={styles.pickItem} onClick={() => onPick(h)}>
                        <span className={collect.who}>
                          <Avatar name={h.name} size="sm" />
                          <span className={styles.cellName}>
                            <strong>{h.name}</strong>
                            <span className={styles.small}>{`${h.className} · Admission no. ${h.admissionNo}`}</span>
                          </span>
                        </span>
                        <span className={collect.hit}>
                          <span className={collect.hitDue}>{`Due ${formatPaise(h.due)}`}</span>
                          {h.note && <Badge tone="info">{h.note}</Badge>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </QueryState>
      </div>
    </Card>
  );
}
