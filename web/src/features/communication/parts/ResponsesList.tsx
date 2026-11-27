import { SearchX, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormKind, FormResponseListDto, FormResponseRowDto, FormResponseState } from '@/api/dto/communicationForms';
import { useGetFormResponsesQuery } from '@/api/endpoints/communicationForms';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Button, Card, DataTable, EmptyState, Select, Skeleton, TextField, type BadgeTone, type Column, type SelectOption } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import styles from '../responses.module.css';
import { pageCount } from './CircularUi';
import { CircularPager } from './CircularList';
import { num } from './formText';
import { HistoryDialog } from './ResponsesDialogs';

interface Chip {
  id: FormResponseState | '';
  label: string;
  count: (c: FormResponseListDto['counts']) => number;
}

const POLL_CHIPS: Chip[] = [
  { id: '', label: 'All', count: (c) => c.all },
  { id: 'answered', label: 'Answered', count: (c) => c.answered },
  { id: 'no_answer', label: 'No answer', count: (c) => c.noAnswer },
];
const CONSENT_CHIPS: Chip[] = [
  { id: '', label: 'All', count: (c) => c.all },
  { id: 'consent', label: 'Consent given', count: (c) => c.consent },
  { id: 'no_consent', label: 'Consent not given', count: (c) => c.noConsent },
  { id: 'no_answer', label: 'No answer', count: (c) => c.noAnswer },
];

function answerTone(row: FormResponseRowDto): BadgeTone {
  if (row.state === 'no_answer') return 'neutral';
  if (row.group === 'consent') return 'success';
  if (row.group === 'no_consent') return 'warning';
  return 'info';
}

function AnswerBadge({ row }: { row: FormResponseRowDto }) {
  return <Badge tone={answerTone(row)}>{row.state === 'no_answer' ? 'No answer' : (row.answerText ?? 'Answered')}</Badge>;
}

/** Who gave the latest answer and when; for a slip also the file and who recorded it. */
function Latest({ row }: { row: FormResponseRowDto }) {
  if (row.state === 'no_answer' || !row.by || row.at === null) return <span className={styles.small}>-</span>;
  return (
    <span className={styles.cell}>
      <span>{`${row.by.name} (${row.by.relation})`}</span>
      <span className={styles.small}>{formatDateTime(row.at)}</span>
      {row.source === 'office' && (
        <span className={styles.chips}>
          <Badge tone="info">Recorded by office</Badge>
          <span className={styles.small}>{`Slip${row.scanName ? `: ${row.scanName}` : ''}${row.recordedBy ? `, recorded by ${row.recordedBy}` : ''}`}</span>
        </span>
      )}
      {row.changes > 0 && <span className={styles.small}>{`Changed ${row.changes} ${row.changes === 1 ? 'time' : 'times'}`}</span>}
    </span>
  );
}

const childLine = (row: FormResponseRowDto): string => (row.divisionLabel ? `${row.divisionLabel}${row.rollNo ? `, roll ${row.rollNo}` : ''}` : '');

interface Props {
  schoolId: string;
  circularId: string;
  kind: FormKind;
  /** Consent form: the divisions the list can be narrowed to. */
  divisions: SelectOption[];
  /** Poll: the options written. */
  pollOptions: string[];
}

/** The answers: filter chips with counts, a search, the option or division choice, and one row per family (poll) or child (consent form). */
export function ResponsesList({ schoolId, circularId, kind, divisions, pollOptions }: Props) {
  const [state, setState] = useState<FormResponseState | ''>('');
  const [option, setOption] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [historyKey, setHistoryKey] = useState<string | null>(null);

  // The search box types freely; the query follows 300 ms after the last key.
  useEffect(() => {
    if (search.trim() === q) return;
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search, q]);

  const { data, isLoading, isFetching, error, refetch } = useGetFormResponsesQuery({
    schoolId,
    circularId,
    ...(state ? { state } : {}),
    ...(option ? { option } : {}),
    ...(divisionId ? { divisionId } : {}),
    ...(q ? { q } : {}),
    ...(page > 1 ? { page } : {}),
  });

  const filtered = state !== '' || option !== '' || divisionId !== '' || q !== '';
  const noun = kind === 'poll' ? 'family' : 'child';
  const nouns = kind === 'poll' ? 'families' : 'children';
  const chips = kind === 'poll' ? POLL_CHIPS : CONSENT_CHIPS;
  const change = (fn: () => void) => {
    fn();
    setPage(1);
  };
  const clear = () => {
    setState('');
    setOption('');
    setDivisionId('');
    setSearch('');
    setQ('');
    setPage(1);
  };

  const columns: Column<FormResponseRowDto>[] = [
    {
      key: 'who',
      header: kind === 'poll' ? 'Family' : 'Child',
      cell: (r) => (
        <span className={styles.cell}>
          <span className={styles.cellStrong}>{r.studentLabel}</span>
          {childLine(r) && <span className={styles.small}>{childLine(r)}</span>}
        </span>
      ),
    },
    { key: 'answer', header: 'Answer', cell: (r) => <AnswerBadge row={r} /> },
    { key: 'latest', header: 'Latest answer', cell: (r) => <Latest row={r} /> },
    {
      key: 'history',
      header: 'History',
      cell: (r) =>
        r.state === 'answered' ? (
          <Button size="sm" variant="secondary" aria-label={`History of ${r.studentLabel}`} onClick={() => setHistoryKey(r.key)}>
            History
          </Button>
        ) : null,
    },
  ];

  return (
    <Card title="Answers">
      <div className={styles.stack}>
        <ul className={styles.filterRow} aria-label={`Show ${nouns}`}>
          {chips.map((c) => (
            <li key={c.id || 'all'}>
              <button type="button" className={cn(styles.chip, state === c.id && styles.chipOn)} aria-pressed={state === c.id} onClick={() => change(() => setState(c.id))}>
                {data ? `${c.label} (${num(c.count(data.counts))})` : c.label}
              </button>
            </li>
          ))}
        </ul>
        <form className={styles.filters} role="search" aria-label={`Find ${nouns}`} onSubmit={(e) => e.preventDefault()}>
          {kind === 'poll' && pollOptions.length > 0 && (
            <Select label="Option" value={option} onChange={(e) => change(() => setOption(e.target.value))} options={[{ value: '', label: 'All options' }, ...pollOptions.map((o) => ({ value: o, label: o }))]} />
          )}
          {kind === 'consent' && divisions.length > 0 && (
            <Select label="Division" value={divisionId} onChange={(e) => change(() => setDivisionId(e.target.value))} options={[{ value: '', label: 'All divisions' }, ...divisions]} />
          )}
          <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Child or guardian name" />
        </form>
        {filtered && (
          <div>
            <Button size="sm" variant="secondary" onClick={clear}>
              Clear filters
            </Button>
          </div>
        )}

        <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={6}>
          {data &&
            (data.items.length === 0 ? (
              isFetching ? (
                <Skeleton lines={4} />
              ) : filtered ? (
                <EmptyState icon={SearchX} title={`No ${noun} matches.`}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </EmptyState>
              ) : (
                <EmptyState icon={Users} title={kind === 'poll' ? 'No family is in this audience.' : 'Nobody is in this audience.'} />
              )
            ) : (
              <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
                <div className={styles.switcher}>
                  <div className={styles.tableWide}>
                    <DataTable caption={kind === 'poll' ? 'Answers of families' : 'Answers of children'} columns={columns} rows={data.items} rowKey={(r) => r.key} />
                  </div>
                  <ul className={cn(styles.cards, styles.cardsNarrow)} aria-label={kind === 'poll' ? 'Answers of families' : 'Answers of children'}>
                    {data.items.map((r) => (
                      <li key={r.key} className={styles.card}>
                        <span className={styles.cell}>
                          <span className={styles.cellStrong}>{r.studentLabel}</span>
                          {childLine(r) && <span className={styles.small}>{childLine(r)}</span>}
                        </span>
                        <span>
                          <AnswerBadge row={r} />
                        </span>
                        <Latest row={r} />
                        {r.state === 'answered' && (
                          <div>
                            <Button size="sm" variant="secondary" aria-label={`History of ${r.studentLabel}`} onClick={() => setHistoryKey(r.key)}>
                              History
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
                <CircularPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? noun : nouns} onPage={setPage} />
              </div>
            ))}
        </QueryState>
      </div>
      {historyKey && <HistoryDialog schoolId={schoolId} circularId={circularId} rowKey={historyKey} onClose={() => setHistoryKey(null)} />}
    </Card>
  );
}
