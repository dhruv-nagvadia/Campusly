import { Download, ScrollText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ChatAccessEntryDto } from '@/api/dto/chat';
import { useExportChatAccessLogMutation, useGetChatAccessLogQuery } from '@/api/endpoints/chat';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, DataTable, EmptyState, TextField, useToast, type Column } from '@/components/ui';
import { downloadText } from '@/features/staff/importFile';
import { CSV_BOM } from '@/features/syllabus/progressUi';
import { CHAT_LOG_PAGE } from '@/domain/chat';
import { stamp } from '../chatStaffUi';
import { CircularPager } from './CircularList';
import { pageCount } from './CircularUi';
import styles from '../chatStaff.module.css';

const ACTION_WORD: Record<ChatAccessEntryDto['action'], string> = { opened: 'Opened', closed: 'Closed', reopened: 'Reopened', exported: 'Downloaded', resolved: 'Resolved a report' };

interface Props {
  schoolId: string;
  q: string;
  page: number;
  /** Change the search text or the page in the address. */
  onChange: (patch: { q?: string; page?: string }) => void;
}

/** The school's access log (Principal): every opening, close, reopen, resolve and download, with a CSV. Shown in place of the list at `?log=1`. */
export function ChatAccessLogPanel({ schoolId, q, page, onChange }: Props) {
  const toast = useToast();
  const { data, isLoading, isFetching, error, refetch } = useGetChatAccessLogQuery({ schoolId, ...(q ? { q } : {}), ...(page > 1 ? { page } : {}) });
  const [exportLog, { isLoading: exporting }] = useExportChatAccessLogMutation();
  const [exportError, setExportError] = useState<string | null>(null);
  const [search, setSearch] = useState(q);

  // The search box types freely; the address follows 300 ms after the last key.
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => onChange({ q: search.trim(), page: '' }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onChange` only sets the address
  }, [search, q]);

  const download = async () => {
    setExportError(null);
    try {
      const res = await exportLog({ schoolId }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setExportError(errorMessage(e));
    }
  };

  const columns: Column<ChatAccessEntryDto>[] = [
    { key: 'at', header: 'Time', cell: (r) => stamp(r.at) },
    {
      key: 'person',
      header: 'Person',
      cell: (r) => (
        <div className={styles.cell}>
          <span className={styles.strong}>{r.person.name}</span>
          <span className={styles.small}>{r.person.roleLabel}</span>
        </div>
      ),
    },
    { key: 'action', header: 'Action', cell: (r) => <Badge tone={r.action === 'closed' ? 'danger' : 'neutral'}>{ACTION_WORD[r.action]}</Badge> },
    { key: 'thread', header: 'Chat', cell: (r) => r.threadLabel },
    { key: 'reason', header: 'Reason', cell: (r) => r.reason },
  ];

  return (
    <div className={styles.stack}>
      <Card padded={false}>
        <div className={styles.logTools}>
          <TextField label="Search the log" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Person, child or teacher" />
          <div className={styles.logButton}>
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void download()}>
              Download CSV
            </Button>
          </div>
        </div>
      </Card>
      {exportError && <Alert tone="danger">{exportError}</Alert>}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
        {data && (
          <Card padded={false}>
            <div className={isFetching ? styles.busy : undefined} aria-busy={isFetching || undefined}>
              {data.items.length === 0 ? (
                <EmptyState icon={ScrollText} title={q ? 'No entry matches this search.' : 'Nobody has opened a chat yet.'}>
                  {q ? undefined : 'Every time a leader opens, closes, reopens or downloads a chat, it is written here.'}
                </EmptyState>
              ) : (
                <>
                  <div className={styles.switcher}>
                    <div className={styles.tableWide}>
                      <DataTable caption="Access log" columns={columns} rows={data.items} rowKey={(r) => r.id} />
                    </div>
                    <ul className={styles.cards} aria-label="Access log">
                      {data.items.map((r) => (
                        <li key={r.id} className={styles.card}>
                          <div className={styles.chips}>
                            <Badge tone={r.action === 'closed' ? 'danger' : 'neutral'}>{ACTION_WORD[r.action]}</Badge>
                            <span className={styles.small}>{stamp(r.at)}</span>
                          </div>
                          <span className={styles.strong}>{`${r.person.name} (${r.person.roleLabel})`}</span>
                          <span className={styles.small}>{r.threadLabel}</span>
                          <span className={styles.small}>{`Reason: ${r.reason}`}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize || CHAT_LOG_PAGE)} total={data.total} noun={data.total === 1 ? 'entry' : 'entries'} onPage={(n) => onChange({ page: n > 1 ? String(n) : '' })} />
                </>
              )}
            </div>
          </Card>
        )}
      </QueryState>
    </div>
  );
}
