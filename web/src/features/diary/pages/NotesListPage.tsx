import { Lock, MessageSquareText, Plus, SearchX } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type { NoteListTab, NoteScope } from '@/api/dto/diaryNotes';
import { useGetNotesQuery } from '@/api/endpoints/diaryNotes';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, EmptyState, PageHeader, Select, Skeleton, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { HomeworkPager, pageCount } from '../parts/HomeworkUi';
import { NoteCards } from '../parts/NoteCards';
import { CATEGORY_LABEL, isCategory, isNoteTab, isSeenState, NOTE_CATEGORIES, NOTE_TABS, patchParams, SEEN_LABEL, TAB_LABEL } from '../parts/noteHelpers';
import styles from '../parts/note.module.css';

const SCOPES: NoteScope[] = ['mine', 'class', 'school'];
const isScope = (v: string | null): v is NoteScope => SCOPES.some((s) => s === v);

const EMPTY_TITLE: Record<NoteListTab, string> = {
  sent: 'You have not written any notes yet.',
  waiting: 'Nothing is waiting for a check.',
  returned: 'No note has been returned.',
  needs_reply: 'No parent is waiting for your reply.',
};

/** Flow 14b-II, screen B8: the notes a teacher wrote, which are seen, which wait for a check, which came back, and the way to a new note. */
export function NotesListPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Notes to parents');
  const [params, setParams] = useSearchParams();
  const scopeParam = params.get('scope');
  const tabParam = params.get('tab');
  const categoryParam = params.get('category');
  const seenParam = params.get('seen');
  const scope = isScope(scopeParam) ? scopeParam : undefined;
  const tab: NoteListTab = isNoteTab(tabParam) ? tabParam : 'sent';
  const category = isCategory(categoryParam) ? categoryParam : undefined;
  const seen = tab === 'sent' && isSeenState(seenParam) ? seenParam : undefined;
  const divisionId = params.get('divisionId') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const go = (patch: Record<string, string>) => setParams((p) => patchParams(p, patch), { replace: true });

  const { data, isLoading, isFetching, error, refetch } = useGetNotesQuery({
    schoolId,
    ...(scope ? { scope } : {}),
    tab,
    ...(category ? { category } : {}),
    ...(seen ? { seen } : {}),
    ...(divisionId ? { divisionId } : {}),
    ...(page > 1 ? { page } : {}),
  });

  const filtered = category !== undefined || seen !== undefined || divisionId !== '';
  const clear = () => go({ category: '', seen: '', divisionId: '', page: '' });

  if (isApiError(error) && (error.status === 403 || error.status === 404) && !data) {
    return (
      <div className={styles.page}>
        <PageHeader title="Notes to parents" />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(error)}
        </EmptyState>
      </div>
    );
  }

  const active: NoteScope = data?.scope ?? scope ?? 'mine';
  const writeButton = (wide: boolean) =>
    data?.can.write ? (
      <ButtonLink to={`/schools/${schoolId}/diary/notes/new`} iconLeft={<Plus size={16} aria-hidden="true" />} {...(wide ? {} : { size: 'lg' as const })}>
        Write a note
      </ButtonLink>
    ) : null;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Notes to parents"
        subtitle={active === 'school' ? 'Notes of your classes. You can read them here.' : 'Private notes to the parents of one child.'}
        actions={
          data && (
            <span className={styles.headerLinks}>
              {data.hasClassTab && (
                <ButtonLink to={`/schools/${schoolId}/diary/notes/class`} variant="secondary">
                  My class
                </ButtonLink>
              )}
              <span className={styles.wideOnly}>{writeButton(true)}</span>
            </span>
          )
        }
      />
      {data && !data.can.write && data.writeReason && <p className={styles.reasonLine}>{data.writeReason}</p>}
      {data?.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
      <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {error && (
              <Alert
                tone="danger"
                title="We could not refresh this"
                action={
                  <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                    Try again
                  </Button>
                }
              >
                {errorMessage(error)}
              </Alert>
            )}
            <Tabs label="Notes to show" value={tab} onChange={(id) => go({ tab: id === 'sent' ? '' : id, seen: '', page: '' })} items={NOTE_TABS.map((id) => ({ id, label: TAB_LABEL[id], count: data.tabs[id] }))} />
            <Card padded={false}>
              <div className={styles.filterActions}>
                <Button className={styles.filterToggle} size="sm" variant="secondary" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>
                  {filtersOpen ? 'Hide filters' : filtered ? 'Filters (on)' : 'Filters'}
                </Button>
              </div>
              <form className={cn(styles.filters, !filtersOpen && styles.filtersHidden)} role="search" aria-label="Filter notes" onSubmit={(e) => e.preventDefault()}>
                <Select label="Category" value={category ?? ''} onChange={(e) => go({ category: e.target.value, page: '' })} options={[{ value: '', label: 'All categories' }, ...NOTE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))]} />
                <Select label="Division" value={divisionId} onChange={(e) => go({ divisionId: e.target.value, page: '' })} options={[{ value: '', label: 'All divisions' }, ...data.divisions.map((d) => ({ value: d.id, label: d.label }))]} />
                {tab === 'sent' && (
                  <Select
                    label="Seen"
                    value={seen ?? ''}
                    onChange={(e) => go({ seen: e.target.value, page: '' })}
                    options={[{ value: '', label: 'All' }, ...(['seen', 'not_seen', 'phone', 'undelivered'] as const).map((s) => ({ value: s, label: SEEN_LABEL[s] }))]}
                  />
                )}
              </form>
              {filtered && (
                <div className={styles.filterActions}>
                  <Button size="sm" variant="secondary" onClick={clear}>
                    Clear filters
                  </Button>
                </div>
              )}
            </Card>
            <div className={cn(isFetching && styles.busy)} aria-busy={isFetching || undefined}>
              {data.items.length === 0 ? (
                isFetching ? (
                  <Skeleton lines={5} />
                ) : filtered ? (
                  <EmptyState icon={SearchX} title="No notes match these filters.">
                    <Button variant="secondary" size="sm" onClick={clear}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState
                    icon={MessageSquareText}
                    title={active === 'school' && tab === 'sent' ? 'No notes have been written yet.' : EMPTY_TITLE[tab]}
                    actions={
                      tab === 'sent' && data.can.write ? (
                        <ButtonLink to={`/schools/${schoolId}/diary/notes/new`} size="sm">
                          Write a note
                        </ButtonLink>
                      ) : undefined
                    }
                  >
                    {tab === 'sent' ? data.writeReason : undefined}
                  </EmptyState>
                )
              ) : (
                <Card padded={false}>
                  <div className={styles.cardList}>
                    <NoteCards schoolId={schoolId} rows={data.items} label="Notes" />
                  </div>
                  <HomeworkPager page={data.page} pages={pageCount(data.total, data.pageSize)} total={data.total} noun={data.total === 1 ? 'note' : 'notes'} previous="Newer" next="Older" onPage={(n) => go({ page: n > 1 ? String(n) : '' })} />
                </Card>
              )}
            </div>
          </>
        )}
      </QueryState>
      {data?.can.write && <div className={styles.postBar}>{writeButton(false)}</div>}
    </div>
  );
}
