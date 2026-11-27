import { Lock, MessageSquareText, PhoneCall, SearchX, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { errorMessage, isApiError } from '@/api/dto/common';
import type {
  FamilyNotOpenedRowDto,
  NoteGuardianHintDto,
  NotSeenRowDto,
} from '@/api/dto/diaryNotes';
import {
  useGetFamiliesNotOpenedQuery,
  useGetNotesQuery,
  useGetNotSeenNotesQuery,
} from '@/api/endpoints/diaryNotes';
import { useGetBehaviourLogQuery } from '@/api/endpoints/diaryBehaviour';
import { QueryState } from '@/components/layout/QueryState';
import {
  Alert,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
} from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { HomeworkPager, pageCount } from '../parts/HomeworkUi';
import { InformByPhoneDrawer } from '../parts/InformByPhoneDrawer';
import { NoteCards } from '../parts/NoteCards';
import {
  CATEGORY_LABEL,
  isCategory,
  isSeenState,
  NOTE_CATEGORIES,
  patchParams,
  plural,
  SEEN_LABEL,
  schoolDays,
} from '../parts/noteHelpers';
import styles from '../parts/note.module.css';

type View = 'notes' | 'not_seen' | 'families';
const VIEWS: View[] = ['notes', 'not_seen', 'families'];
const isView = (v: string | null): v is View => VIEWS.some((x) => x === v);

const statusOf = (e: unknown): number => (isApiError(e) ? e.status : 0);

/** Flow 14b-II, screens B11 and B12: every note about the children of the class by any teacher, the Not seen list with "Informed by phone", and the families that have not opened the Diary. */
export function ClassNotesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Notes for my class');
  const [params, setParams] = useSearchParams();
  const viewParam = params.get('view');
  const view: View = isView(viewParam) ? viewParam : 'notes';
  const divisionId = params.get('divisionId') ?? '';
  const categoryParam = params.get('category');
  const seenParam = params.get('seen');
  const category = isCategory(categoryParam) ? categoryParam : undefined;
  const seen = isSeenState(seenParam) ? seenParam : undefined;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [phoneFor, setPhoneFor] = useState<NotSeenRowDto | null>(null);
  const go = (patch: Record<string, string>) =>
    setParams((p) => patchParams(p, patch), { replace: true });

  const division = divisionId ? { divisionId } : {};
  const all = useGetNotesQuery({
    schoolId,
    scope: 'class',
    ...division,
    ...(category ? { category } : {}),
    ...(seen ? { seen } : {}),
    ...(page > 1 ? { page } : {}),
  });
  const notSeen = useGetNotSeenNotesQuery({ schoolId, ...division });
  const families = useGetFamiliesNotOpenedQuery({ schoolId, ...division });
  // The Behaviour log button shows only when the server lets this person read the log (allowed and switched on).
  const behaviourLog = useGetBehaviourLogQuery({ schoolId });

  const crumbs = [
    { label: 'Notes to parents', to: `/schools/${schoolId}/diary/notes` },
    { label: 'Notes for my class' },
  ];
  const queries = [all, notSeen, families];
  const nothingLoaded = queries.every((q) => !q.data);
  const errors = queries.map((q) => statusOf(q.error));
  if (nothingLoaded && errors.includes(403)) {
    return (
      <div className={styles.page}>
        <PageHeader title="Notes for my class" breadcrumb={crumbs} />
        <EmptyState icon={Lock} title="You cannot open this page.">
          {errorMessage(queries.find((q) => statusOf(q.error) === 403)?.error)}
        </EmptyState>
      </div>
    );
  }
  if (nothingLoaded && errors.includes(404)) {
    return (
      <div className={styles.page}>
        <PageHeader title="Notes for my class" breadcrumb={crumbs} />
        <EmptyState
          icon={SearchX}
          title="This class was not found."
          actions={
            <Button variant="secondary" size="sm" onClick={() => go({ divisionId: '' })}>
              Show my class
            </Button>
          }
        />
      </div>
    );
  }

  const divisions =
    notSeen.data?.divisions ?? families.data?.divisions ?? all.data?.divisions ?? [];
  const label =
    notSeen.data?.divisionLabel ??
    families.data?.divisionLabel ??
    divisions.find((d) => d.id === divisionId)?.label ??
    '';
  const days = notSeen.data?.days ?? families.data?.days ?? 2;
  const notSeenLabel = `Not seen in ${plural(days, 'day', 'days')}`;
  const loadingAll = all.isLoading && notSeen.isLoading && families.isLoading;
  const filtered = category !== undefined || seen !== undefined;
  const clear = () => go({ category: '', seen: '', page: '' });
  const readOnly =
    notSeen.data?.readOnlyReason ??
    families.data?.readOnlyReason ??
    all.data?.readOnlyReason ??
    null;
  const refetchAll = () => {
    void all.refetch();
    void notSeen.refetch();
    void families.refetch();
  };

  const retryBox = (error: unknown, retry: () => void) => (
    <Alert
      tone="danger"
      title="We could not load this"
      action={
        <Button size="sm" variant="secondary" onClick={retry}>
          Try again
        </Button>
      }
    >
      {errorMessage(error)}
    </Alert>
  );

  return (
    <div className={styles.page}>
      <PageHeader
        title="Notes for my class"
        subtitle={
          label
            ? `Notes about the children of ${label}, by any teacher.`
            : 'Notes about the children of your class, by any teacher.'
        }
        breadcrumb={crumbs}
        actions={
          behaviourLog.data && (
            <ButtonLink to={`/schools/${schoolId}/diary/behaviour`} variant="secondary">
              Behaviour log
            </ButtonLink>
          )
        }
      />
      {readOnly && <p className={styles.reasonLine}>{readOnly}</p>}
      <QueryState
        loading={loadingAll}
        error={nothingLoaded ? (all.error ?? notSeen.error ?? families.error) : undefined}
        retry={refetchAll}
        lines={8}
      >
        {divisions.length > 1 ? (
          <Select
            label="Division"
            value={divisionId || (notSeen.data?.divisionId ?? '')}
            onChange={(e) => go({ divisionId: e.target.value, page: '', category: '', seen: '' })}
            options={divisions.map((d) => ({ value: d.id, label: d.label }))}
          />
        ) : (
          label && <p className={styles.body}>{`Division: ${label}`}</p>
        )}
        <p className={styles.small}>
          Mobile numbers are hidden. Ask the office, or call from the school phone.
        </p>
        <Tabs
          label="Notes for my class"
          value={view}
          onChange={(id) => go({ view: id === 'notes' ? '' : id, page: '' })}
          items={[
            { id: 'notes', label: 'All notes', ...(all.data ? { count: all.data.total } : {}) },
            {
              id: 'not_seen',
              label: notSeenLabel,
              ...(notSeen.data ? { count: notSeen.data.total } : {}),
            },
            {
              id: 'families',
              label: 'Families not opened',
              ...(families.data ? { count: families.data.total } : {}),
            },
          ]}
        />

        {view === 'notes' && (
          <>
            {all.error && all.data && retryBox(all.error, () => void all.refetch())}
            {all.data && (
              <Card padded={false}>
                <div className={styles.filterActions}>
                  <Button
                    className={styles.filterToggle}
                    size="sm"
                    variant="secondary"
                    aria-expanded={filtersOpen}
                    onClick={() => setFiltersOpen((o) => !o)}
                  >
                    {filtersOpen ? 'Hide filters' : filtered ? 'Filters (on)' : 'Filters'}
                  </Button>
                </div>
                <form
                  className={cn(styles.filters, !filtersOpen && styles.filtersHidden)}
                  role="search"
                  aria-label="Filter notes"
                  onSubmit={(e) => e.preventDefault()}
                >
                  <Select
                    label="Category"
                    value={category ?? ''}
                    onChange={(e) => go({ category: e.target.value, page: '' })}
                    options={[
                      { value: '', label: 'All categories' },
                      ...NOTE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] })),
                    ]}
                  />
                  <Select
                    label="Seen"
                    value={seen ?? ''}
                    onChange={(e) => go({ seen: e.target.value, page: '' })}
                    options={[
                      { value: '', label: 'All' },
                      ...(['seen', 'not_seen', 'phone', 'undelivered'] as const).map((s) => ({
                        value: s,
                        label: SEEN_LABEL[s],
                      })),
                    ]}
                  />
                </form>
                {filtered && (
                  <div className={styles.filterActions}>
                    <Button size="sm" variant="secondary" onClick={clear}>
                      Clear filters
                    </Button>
                  </div>
                )}
              </Card>
            )}
            <div
              className={cn(all.isFetching && styles.busy)}
              aria-busy={all.isFetching || undefined}
            >
              {all.isLoading ? (
                <Skeleton lines={5} />
              ) : !all.data ? (
                all.error && retryBox(all.error, () => void all.refetch())
              ) : all.data.items.length === 0 ? (
                filtered ? (
                  <EmptyState icon={SearchX} title="No notes match these filters.">
                    <Button variant="secondary" size="sm" onClick={clear}>
                      Clear filters
                    </Button>
                  </EmptyState>
                ) : (
                  <EmptyState
                    icon={MessageSquareText}
                    title="No notes have been written about this class yet."
                  />
                )
              ) : (
                <Card padded={false}>
                  <div className={styles.cardList}>
                    <NoteCards
                      schoolId={schoolId}
                      rows={all.data.items}
                      label="Notes about the class"
                      showWriter
                    />
                  </div>
                  <HomeworkPager
                    page={all.data.page}
                    pages={pageCount(all.data.total, all.data.pageSize)}
                    total={all.data.total}
                    noun={all.data.total === 1 ? 'note' : 'notes'}
                    previous="Newer"
                    next="Older"
                    onPage={(n) => go({ page: n > 1 ? String(n) : '' })}
                  />
                </Card>
              )}
            </div>
          </>
        )}

        {view === 'not_seen' && (
          <div
            className={cn(styles.stack, notSeen.isFetching && styles.busy)}
            aria-busy={notSeen.isFetching || undefined}
          >
            {notSeen.isLoading ? (
              <Skeleton lines={5} />
            ) : !notSeen.data ? (
              notSeen.error && retryBox(notSeen.error, () => void notSeen.refetch())
            ) : (
              <>
                {notSeen.error && retryBox(notSeen.error, () => void notSeen.refetch())}
                {!notSeen.data.can.phone && notSeen.data.items.length > 0 && (
                  <p className={styles.reasonLine}>
                    {notSeen.data.readOnlyReason ?? 'Only the class teacher records phone calls.'}
                  </p>
                )}
                {notSeen.data.items.length === 0 ? (
                  <EmptyState icon={PhoneCall} title="Every note has been seen." />
                ) : (
                  <Card padded={false}>
                    <div className={styles.cardList}>
                      <ul className={styles.cards} aria-label={notSeenLabel}>
                        {notSeen.data.items.map((r) => (
                          <li key={r.noteId} className={styles.card}>
                            <span className={styles.cardMain}>
                              <span
                                className={styles.sectionTitle}
                              >{`${r.studentName}${r.roll !== null ? ` · Roll ${r.roll}` : ''}`}</span>
                              <span className={styles.chipRow}>
                                <Badge tone="accent">{CATEGORY_LABEL[r.category]}</Badge>
                                <span className={styles.small}>{`Written by ${r.writerName}`}</span>
                                <span
                                  className={styles.small}
                                >{`Sent ${formatDate(r.sentAt)} · ${schoolDays(r.daysSince)}`}</span>
                                {r.reminderSent && <Badge tone="info">Reminder sent</Badge>}
                              </span>
                              <Guardians guardians={r.guardians} />
                              <span className={styles.cardActions}>
                                {notSeen.data?.can.phone && (
                                  <Button
                                    size="sm"
                                    iconLeft={<PhoneCall size={14} aria-hidden="true" />}
                                    onClick={() => setPhoneFor(r)}
                                  >
                                    Informed by phone
                                  </Button>
                                )}
                                <ButtonLink
                                  to={`/schools/${schoolId}/diary/notes/${r.noteId}`}
                                  size="sm"
                                  variant="secondary"
                                >
                                  View note
                                </ButtonLink>
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        )}

        {view === 'families' && (
          <div
            className={cn(styles.stack, families.isFetching && styles.busy)}
            aria-busy={families.isFetching || undefined}
          >
            {families.isLoading ? (
              <Skeleton lines={5} />
            ) : !families.data ? (
              families.error && retryBox(families.error, () => void families.refetch())
            ) : (
              <>
                {families.error && retryBox(families.error, () => void families.refetch())}
                <p
                  className={styles.small}
                >{`Families that have not opened the Diary for ${schoolDays(families.data.days)}. Call from the school phone. Numbers are hidden here.`}</p>
                {families.data.items.length === 0 ? (
                  <EmptyState icon={UsersRound} title="Every family has opened the Diary." />
                ) : (
                  <Card padded={false}>
                    <div className={styles.cardList}>
                      <ul className={styles.cards} aria-label="Families not opened">
                        {families.data.items.map((r) => (
                          <FamilyCard key={r.studentId} row={r} />
                        ))}
                      </ul>
                    </div>
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </QueryState>

      {phoneFor && (
        <InformByPhoneDrawer
          key={phoneFor.noteId}
          schoolId={schoolId}
          noteId={phoneFor.noteId}
          studentName={phoneFor.studentName}
          categoryLabel={CATEGORY_LABEL[phoneFor.category]}
          sentAt={phoneFor.sentAt}
          guardians={phoneFor.guardians}
          onClose={() => setPhoneFor(null)}
        />
      )}
    </div>
  );
}

/** Guardian names with the masked mobile ("98250 XXXXX"): never a full number (Q12). */
function Guardians({ guardians }: { guardians: NoteGuardianHintDto[] }) {
  if (guardians.length === 0)
    return <p className={styles.small}>No guardian with a number is on record.</p>;
  return (
    <ul className={styles.guardians} aria-label="Guardians">
      {guardians.map((g) => (
        <li key={g.guardianId} className={styles.guardian}>
          <span className={styles.body}>{`${g.name} (${g.relation})`}</span>
          <span className={styles.small}>{g.maskedMobile}</span>
        </li>
      ))}
    </ul>
  );
}

function FamilyCard({ row }: { row: FamilyNotOpenedRowDto }) {
  return (
    <li className={styles.card}>
      <span className={styles.cardMain}>
        <span
          className={styles.sectionTitle}
        >{`${row.studentName}${row.roll !== null ? ` · Roll ${row.roll}` : ''}`}</span>
        <span className={styles.chipRow}>
          {row.lastOpenedAt === null ? (
            <Badge tone="warning">Never opened</Badge>
          ) : (
            <span
              className={styles.small}
            >{`Last opened ${formatDate(row.lastOpenedAt)}${row.daysSince !== null ? ` · ${schoolDays(row.daysSince)} ago` : ''}`}</span>
          )}
        </span>
        <Guardians guardians={row.guardians} />
      </span>
    </li>
  );
}
