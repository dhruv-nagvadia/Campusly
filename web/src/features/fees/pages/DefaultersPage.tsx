import { CheckCircle2, SearchX } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { DefaulterRowDto, DefaultersFilters, RemindResultDto } from '@/api/dto/dues';
import { duesApi, useGetDefaultersQuery, useLogExportMutation, useRemindDefaultersMutation } from '@/api/endpoints/dues';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Checkbox, EmptyState, PageHeader, Select, TextField, useToast } from '@/components/ui';
import { BUCKETS, MAX_NOTICES, NOTICE_LIMIT_ERROR, type Bucket } from '@/domain/dues';
import { formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { downloadText } from '../../staff/importFile';
import { DefaulterRows } from '../parts/DefaulterRows';
import { defaultersCsv, fineRemindersPath, noticePath, remindersPath } from '../parts/duesBits';
import { DuesPager } from '../parts/DuesPager';
import { istDay } from '../parts/today';
import duesStyles from '../dues.module.css';
import feeStyles from '../fees.module.css';

const MIN_ERROR = 'Enter whole rupees, for example 5000.';
const READ_ONLY_NOTE = 'Only the Cashier and the Accountant send reminders and notices.';

type SortKey = 'overdue' | 'overdue-asc' | 'days' | 'days-asc' | 'name' | 'class';
const SORTS: Record<SortKey, { label: string; sort: NonNullable<DefaultersFilters['sort']>; dir: 'asc' | 'desc' }> = {
  overdue: { label: 'Overdue amount, largest first', sort: 'overdue', dir: 'desc' },
  'overdue-asc': { label: 'Overdue amount, smallest first', sort: 'overdue', dir: 'asc' },
  days: { label: 'Days overdue, most first', sort: 'days', dir: 'desc' },
  'days-asc': { label: 'Days overdue, fewest first', sort: 'days', dir: 'asc' },
  // the server sorts names and classes A to Z when no direction is given (its default is desc)
  name: { label: 'Child name, A to Z', sort: 'name', dir: 'desc' },
  class: { label: 'Class, A to Z', sort: 'class', dir: 'desc' },
};
const SORT_OPTIONS = (Object.keys(SORTS) as SortKey[]).map((k) => ({ value: k, label: SORTS[k].label }));

const BUCKET_OPTIONS = BUCKETS.map((b) => ({ value: b, label: b }));
const cleanRupees = (text: string): string => text.replace(/[,\s]/g, '');
const validRupees = (digits: string): boolean => digits === '' || /^\d{1,9}$/.test(digits);

/** Flow 12b, screen 11: every child with fees past the due date, how much and for how long. Remind, print notices, export. */
export function DefaultersPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Defaulters');
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  // The filters live in the address, so a view can be shared.
  const q = params.get('q') ?? '';
  const classId = params.get('classId') ?? '';
  const bucketParam = params.get('bucket') ?? '';
  const bucket: Bucket = (BUCKETS as readonly string[]).includes(bucketParam) ? (bucketParam as Bucket) : 'All';
  const urlMinText = params.get('min') ?? '';
  const urlMin = /^\d{1,9}$/.test(urlMinText) ? Number(urlMinText) : 0;
  const sortParam = params.get('sort') ?? 'overdue';
  const dirParam = params.get('dir') === 'asc' ? 'asc' : 'desc';
  const sortKey = ((): SortKey => {
    const k = `${sortParam}${dirParam === 'asc' ? '-asc' : ''}` as SortKey;
    return SORT_OPTIONS.some((o) => o.value === k) ? k : 'overdue';
  })();
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [search, setSearch] = useState(q);
  const [minInput, setMinInput] = useState(urlMinText);
  const minDigits = cleanRupees(minInput);
  const minError = validRupees(minDigits) ? undefined : MIN_ERROR;

  // Typing waits a moment before it changes the address. A bad amount is not sent.
  useEffect(() => {
    const t = setTimeout(() => {
      setParams(
        (p) => {
          const wantQ = search.trim();
          const wantMin = validRupees(minDigits) ? minDigits : (p.get('min') ?? '');
          if ((p.get('q') ?? '') === wantQ && (p.get('min') ?? '') === wantMin) return p;
          const n = new URLSearchParams(p);
          if (wantQ) n.set('q', wantQ);
          else n.delete('q');
          if (wantMin && wantMin !== '0') n.set('min', wantMin);
          else n.delete('min');
          n.delete('page');
          return n;
        },
        { replace: true },
      );
    }, 300);
    return () => clearTimeout(t);
  }, [search, minDigits, setParams]);

  const change = (patch: Record<string, string>, keepPage = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        if (!keepPage) n.delete('page');
        return n;
      },
      { replace: true },
    );

  const pickSort = (k: SortKey) => change({ sort: k === 'overdue' ? '' : SORTS[k].sort, dir: SORTS[k].dir === 'asc' ? 'asc' : '' });
  const sorting = SORTS[sortKey];
  const filters: DefaultersFilters = {
    ...(q ? { q } : {}),
    ...(classId ? { classId } : {}),
    ...(bucket !== 'All' ? { bucket } : {}),
    ...(urlMin > 0 ? { min: urlMin * 100 } : {}),
    sort: sorting.sort,
    ...(sorting.dir === 'asc' ? { dir: 'asc' as const } : {}),
    ...(page > 1 ? { page } : {}),
  };
  const filtered = !!(q || classId || bucket !== 'All' || urlMin > 0);
  const { data, isLoading, isFetching, error, refetch } = useGetDefaultersQuery({ schoolId, filters });
  const [remind] = useRemindDefaultersMutation();
  const [logExport] = useLogExportMutation();
  const [fetchPage] = duesApi.useLazyGetDefaultersQuery();

  // Ticked rows belong to the filter they were ticked in: a different filter starts with nothing ticked.
  const filterKey = `${q}|${classId}|${bucket}|${urlMin}`;
  const [sel, setSel] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const selected = useMemo(() => new Set(sel.key === filterKey ? sel.ids : []), [sel, filterKey]);
  const setSelected = (ids: Iterable<string>) => setSel({ key: filterKey, ids: [...ids] });

  const [sending, setSending] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<RemindResultDto | null>(null);

  const rows = data?.rows ?? [];
  const canRemind = !!data?.can.remind;
  const pageIds = rows.map((r) => r.studentId);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const total = data?.total ?? 0;

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };
  const togglePage = (on: boolean) => {
    const next = new Set(selected);
    for (const id of pageIds) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
  };

  const send = async (ids: string[], who: string) => {
    setSending(who);
    try {
      const r = await remind({ schoolId, studentIds: ids }).unwrap();
      setResult(r);
      toast(`Reminders sent to ${r.sent} parents. ${r.skipped} skipped.`);
      if (who === 'bar') setSelected([]);
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setSending(null);
    }
  };

  const printNotices = () => {
    if (selected.size > MAX_NOTICES) {
      toast(NOTICE_LIMIT_ERROR, 'warning');
      return;
    }
    navigate(noticePath(schoolId, [...selected]));
  };

  const exportCsv = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
      const all: DefaulterRowDto[] = [];
      for (let p = 1; p <= pages; p++) {
        const one = await fetchPage({ schoolId, filters: { ...filters, page: p } }, true).unwrap();
        all.push(...one.rows);
      }
      downloadText(`defaulters-${istDay()}.csv`, defaultersCsv(all));
      void logExport({ schoolId, what: 'defaulters', count: all.length }).unwrap().catch(() => undefined);
      toast('Export done.');
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setExporting(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setMinInput('');
    setParams(
      (p) => {
        const n = new URLSearchParams();
        for (const k of ['sort', 'dir']) {
          const v = p.get(k);
          if (v) n.set(k, v);
        }
        return n;
      },
      { replace: true },
    );
  };

  return (
    <div className={feeStyles.page}>
      <PageHeader
        title="Defaulters"
        subtitle={data?.year ? `Children with fees past the due date, ${data.year.name}.` : 'Children with fees past the due date.'}
        actions={
          <div className={feeStyles.pageActions}>
            <Button variant="secondary" loading={exporting} disabled={!data || data.total === 0} onClick={() => void exportCsv()}>
              Export CSV
            </Button>
          </div>
        }
      />

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.reason && <Alert tone="warning">{data.reason}</Alert>}
            {!data.fineRuleOn && (
              <Alert
                tone="info"
                action={
                  data.can.settings ? (
                    <ButtonLink to={fineRemindersPath(schoolId)} size="sm" variant="secondary">
                      Open settings
                    </ButtonLink>
                  ) : undefined
                }
              >
                Late fines are off for this school.
              </Alert>
            )}
            {!data.can.remind && !data.reason && <Alert tone="info">{READ_ONLY_NOTE}</Alert>}

            <div className={feeStyles.kpis}>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Children with overdue fees</span>
                <span className={feeStyles.kpiValue}>{data.totals.children}</span>
              </div>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Overdue amount</span>
                <span className={feeStyles.kpiValue}>{formatPaise(data.totals.overdue)}</span>
              </div>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Of which late fines</span>
                <span className={feeStyles.kpiValue}>{formatPaise(data.totals.fines)}</span>
              </div>
              <div className={feeStyles.kpi}>
                <span className={feeStyles.kpiLabel}>Reminders sent this month</span>
                <span className={feeStyles.kpiValue}>{data.totals.remindersThisMonth}</span>
              </div>
            </div>
          </>
        )}

        <Card>
          <div className={feeStyles.filterRow}>
            <TextField label="Search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Child, admission no. or parent mobile" />
            <Select label="Class" value={classId} onChange={(e) => change({ classId: e.target.value })} options={[{ value: '', label: 'All classes' }, ...(data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
            <Select label="Overdue for" value={bucket} onChange={(e) => change({ bucket: e.target.value === 'All' ? '' : e.target.value })} options={BUCKET_OPTIONS} />
            <TextField label="At least (Rs)" inputMode="numeric" value={minInput} onChange={(e) => setMinInput(e.target.value)} placeholder="0" error={minError} />
            <Select label="Sort by" value={sortKey} onChange={(e) => pickSort(e.target.value as SortKey)} options={SORT_OPTIONS} />
          </div>
        </Card>

        {result && (
          <Alert
            tone="success"
            action={
              <ButtonLink to={remindersPath(schoolId)} size="sm" variant="secondary">
                Open reminders log
              </ButtonLink>
            }
          >
            {`Reminders sent to ${result.sent} parents. ${result.skipped} skipped.`}
          </Alert>
        )}

        {data && (
          <Card padded={false}>
            {data.total === 0 ? (
              filtered ? (
                <EmptyState icon={SearchX} title="No child matches these filters." actions={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
              ) : (
                <EmptyState icon={CheckCircle2} title="No overdue fees. Nobody is behind on payments." />
              )
            ) : (
              <div className={isFetching ? feeStyles.dim : undefined}>
                {canRemind && (
                  <div className={duesStyles.toolbar}>
                    <Checkbox label={`Select all ${rows.length} on this page`} checked={allOnPage} onChange={(e) => togglePage(e.target.checked)} />
                    {allOnPage && total > rows.length && selected.size < total && (
                      <Button variant="ghost" size="sm" onClick={() => setSelected(data.ids)}>
                        {`Select all ${total} children in this filter`}
                      </Button>
                    )}
                  </div>
                )}
                <DefaulterRows rows={rows} schoolId={schoolId} canRemind={canRemind} selected={selected} onToggle={toggle} sendingId={sending && sending !== 'bar' ? sending : null} busy={sending !== null} onRemind={(id) => void send([id], id)} />
                <DuesPager page={data.page} pageSize={data.pageSize} total={total} noun={total === 1 ? 'child' : 'children'} onPage={(p) => change({ page: p > 1 ? String(p) : '' }, true)} />
              </div>
            )}
          </Card>
        )}

        {canRemind && selected.size > 0 && (
          <div className={duesStyles.selectionBar} role="region" aria-label="Selected children">
            <span className={duesStyles.selectionText}>
              <span>{`${selected.size} selected`}</span>
              {selected.size > MAX_NOTICES && <span className={feeStyles.small}>{NOTICE_LIMIT_ERROR}</span>}
            </span>
            <div className={duesStyles.selectionActions}>
              <Button loading={sending === 'bar'} disabled={sending !== null && sending !== 'bar'} onClick={() => void send([...selected], 'bar')}>
                Send reminder
              </Button>
              <Button variant="secondary" onClick={printNotices}>
                Print demand notices
              </Button>
              <Button variant="ghost" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          </div>
        )}
      </QueryState>
    </div>
  );
}
