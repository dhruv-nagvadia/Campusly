import { Copy, Download, Filter, Package, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { ExamListDto } from '@/api/dto/exams';
import { useExportExamListMutation, useGetExamListQuery } from '@/api/endpoints/exams';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Select, TextField, useToast } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { downloadText } from '@/features/staff/importFile';
import { EXAM_STATUSES, EXAM_STATUS_LABELS, type ExamStatus } from '@/domain/exams';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ExamCopyDialog } from '../parts/ExamCopyDialog';
import { ExamPackDialog } from '../parts/ExamPackDialog';
import { ExamQueryState, isDenied } from '../parts/ExamQueryState';
import { ExamRows } from '../parts/ExamRows';
import { ExamTabs, ExamYearSelect } from '../parts/ExamTabs';
import { RunJobsButton } from '../sheet/parts/RunJobsButton';
import { ExamStrip, ExamTiles } from '../parts/ExamTiles';
import { newExamPath } from '../examsUi';
import styles from '../examList.module.css';
import page from '../exams.module.css';

const SUBTITLE = (year: string) => `The exams of ${year}, with their terms, classes and status.`;
const CSV_BOM = '﻿';

/** Flow 15a-1, screen a1 (with the dialogs of a3): every exam of a year, the status tiles, filters, the order of work and what is not Ready. */
export function ExamListPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Exams');
  const [params, setParams] = useSearchParams();
  const yearId = params.get('year') ?? undefined;
  const termId = params.get('term') ?? undefined;
  const groupId = params.get('group') ?? undefined;
  const statusParam = params.get('status');
  const status = EXAM_STATUSES.find((s) => s === statusParam);
  const q = params.get('q') ?? '';
  const dialog = params.get('dialog');
  const { data, isLoading, error, refetch } = useGetExamListQuery({ schoolId, yearId, termId, groupId, status, q: q || undefined });

  const setParam = (changes: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(changes)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );

  return (
    <div className={page.page}>
      {(!data || isDenied(error)) && <PageHeader title="Exams" subtitle="The exams of the year, with their terms, classes and status." />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <ExamListView schoolId={schoolId} data={data} q={q} filters={{ termId, groupId, status }} dialog={dialog} initialGroup={groupId} setParam={setParam} />}
      </ExamQueryState>
    </div>
  );
}

interface ViewProps {
  schoolId: string;
  data: ExamListDto;
  q: string;
  filters: { termId?: string; groupId?: string; status?: ExamStatus };
  dialog: string | null;
  initialGroup?: string;
  setParam: (changes: Record<string, string | null>) => void;
}

function ExamListView({ schoolId, data, q, filters, dialog, initialGroup, setParam }: ViewProps) {
  const toast = useToast();
  const [exportList, { isLoading: exporting }] = useExportExamListMutation();
  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const { can, year } = data;
  const reason = data.readOnlyReason;
  const filterCount = [filters.termId, filters.groupId, filters.status, q].filter(Boolean).length;
  const teacherView = !can.add && !can.exportList && !can.viewSetup;
  const open = (d: 'pack' | 'copy') => setParam({ dialog: d });
  const close = () => setParam({ dialog: null });

  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => setParam({ q: search.trim() }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const download = async () => {
    setExportError(null);
    try {
      const res = await exportList({ schoolId, body: { yearId: year.id } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, CSV_BOM + res.csv);
      toast(res.message || `Exam list exported. ${data.total} rows.`);
    } catch (e) {
      setExportError(errorMessage(e));
    }
  };

  const clearFilters = () => {
    setSearch('');
    setParam({ term: null, group: null, status: null, q: null });
  };

  const addTo = newExamPath(schoolId, [filters.termId ? `term=${filters.termId}` : '', filters.groupId ? `group=${filters.groupId}` : ''].filter(Boolean).join('&'));
  const noExams = data.tiles.total === 0 && filterCount === 0;

  return (
    <>
      <PageHeader
        title="Exams"
        subtitle={SUBTITLE(year.name)}
        actions={
          <div className={page.headActions}>
            {can.exportList && (
              <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting} onClick={() => void download()}>
                Export CSV
              </Button>
            )}
            {can.viewSetup && <RunJobsButton schoolId={schoolId} />}
            <Button variant="secondary" iconLeft={<Copy size={16} aria-hidden="true" />} disabled={!can.copyYear} title={can.copyYear ? undefined : (reason ?? undefined)} onClick={() => open('copy')}>
              Copy from last year
            </Button>
            <Button variant="secondary" iconLeft={<Package size={16} aria-hidden="true" />} disabled={!can.usePack} title={can.usePack ? undefined : (reason ?? undefined)} onClick={() => open('pack')}>
              Use board pack
            </Button>
            {can.add ? (
              <ButtonLink to={addTo} iconLeft={<Plus size={16} aria-hidden="true" />}>
                Add exam
              </ButtonLink>
            ) : (
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled title={reason ?? undefined}>
                Add exam
              </Button>
            )}
          </div>
        }
      />
      <ExamTabs schoolId={schoolId} active="exams" viewSetup={can.viewSetup} yearId={year.id} />
      <div className={page.yearRow}>
        <ExamYearSelect years={data.years} value={year.id} onChange={(id) => setParam({ year: id, term: null, group: null })} />
      </div>
      {reason && <Alert tone={year.status === 'closed' && !year.reopened ? 'warning' : 'info'}>{reason}</Alert>}
      {exportError && <Alert tone="danger">{exportError}</Alert>}
      {data.notReady.length > 0 && (
        <Alert tone="warning" title="Marks entry cannot open yet for some groups.">
          <ul className={page.list}>
            {data.notReady.map((n) => (
              <li key={n.groupId} className={page.listItem}>
                {n.text}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <ExamTiles tiles={data.tiles} active={filters.status} onPick={(s) => setParam({ status: s ?? null })} />
      <ExamStrip steps={data.strip} />

      {!noExams && (
        <>
          <div className={styles.filterToggle}>
            <Button variant="secondary" iconLeft={<Filter size={16} aria-hidden="true" />} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
              {filterCount > 0 ? `Filters (${filterCount})` : 'Filters'}
            </Button>
          </div>
          <div className={cn(styles.filters, filtersOpen && styles.filtersOpen)}>
            <Select
              label="Term"
              value={filters.termId ?? ''}
              onChange={(e) => setParam({ term: e.target.value || null })}
              options={[{ value: '', label: 'All terms' }, ...data.options.terms.map((t) => ({ value: t.id, label: t.name }))]}
            />
            <Select
              label="Exam group"
              value={filters.groupId ?? ''}
              onChange={(e) => setParam({ group: e.target.value || null })}
              options={[{ value: '', label: 'All groups' }, ...data.options.groups.map((g) => ({ value: g.id, label: g.name }))]}
            />
            <Select
              label="Status"
              value={filters.status ?? ''}
              onChange={(e) => setParam({ status: e.target.value || null })}
              options={[{ value: '', label: 'Any status' }, ...EXAM_STATUSES.map((s) => ({ value: s, label: EXAM_STATUS_LABELS[s] }))]}
            />
            <TextField label="Search by name" type="search" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
          </div>
        </>
      )}

      {data.items.length > 0 ? (
        <ExamRows schoolId={schoolId} items={data.items} />
      ) : noExams ? (
        teacherView ? (
          <EmptyState title="None of your classes has an exam yet." />
        ) : (
          <EmptyState
            title={`No exams in ${year.name} yet.`}
            actions={
              <div className={page.buttons}>
                <Button variant="secondary" disabled={!can.usePack} title={can.usePack ? undefined : (reason ?? undefined)} onClick={() => open('pack')}>
                  Use board pack
                </Button>
                {can.add ? (
                  <ButtonLink to={addTo}>Add exam</ButtonLink>
                ) : (
                  <Button disabled title={reason ?? undefined}>
                    Add exam
                  </Button>
                )}
              </div>
            }
          >
            {can.add ? 'Start from the board pack or add the first exam by hand.' : (reason ?? 'There is nothing to show yet.')}
          </EmptyState>
        )
      ) : (
        <EmptyState
          title="No exam matches these filters."
          actions={
            <Button variant="secondary" onClick={clearFilters}>
              Show all exams
            </Button>
          }
        />
      )}

      {dialog === 'pack' && can.usePack && <ExamPackDialog schoolId={schoolId} yearId={year.id} groups={data.options.groups} initialGroupId={initialGroup} onClose={close} />}
      {dialog === 'copy' && can.copyYear && <ExamCopyDialog schoolId={schoolId} yearId={year.id} yearName={year.name} onClose={close} />}
    </>
  );
}
