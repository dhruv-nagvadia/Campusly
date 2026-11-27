import { Inbox, Plus, Search, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetEnquiryBoardQuery } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Select, Tabs, TextField } from '@/components/ui';
import { ENQUIRY_STAGES, ENQUIRY_STAGE_LABELS, type EnquiryStage } from '@/domain/admissions';
import { ADMISSIONS_CLOSED_BANNER, NO_CLASSES_IN_YEAR } from '@/domain/enquiries';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { AddEnquiryDrawer } from '../parts/AddEnquiryDrawer';
import { EnquiryCard } from '../parts/EnquiryCard';
import { ShareLinkModal } from '../parts/ShareLinkModal';
import styles from '../enquiries.module.css';

const SEARCH_MIN = 2;

/** Flow 10, screen 1: every enquiry of the season by stage, and who to call today. */
export function EnquiriesBoardPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Enquiries');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [classKey, setClassKey] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [source, setSource] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [stage, setStage] = useState<EnquiryStage>('new');
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);

  // Search waits for a short pause in typing.
  useEffect(() => {
    const t = setTimeout(() => setSearch(typed.trim()), 250);
    return () => clearTimeout(t);
  }, [typed]);

  const searching = search.length >= SEARCH_MIN;
  const { data, isLoading, isFetching, error, refetch } = useGetEnquiryBoardQuery({
    schoolId,
    q: searching ? search : undefined,
    classKey: classKey || undefined,
    ownerId: ownerId || undefined,
    source: source || undefined,
    due: dueOnly || undefined,
  });
  const filtered = !!(searching || classKey || ownerId || source || dueOnly);
  const reset = () => {
    setTyped('');
    setSearch('');
    setClassKey('');
    setOwnerId('');
    setSource('');
    setDueOnly(false);
  };
  const base = `/schools/${schoolId}/admissions`;
  const reason = data?.readOnlyReason ?? undefined;
  const itemsOf = (s: EnquiryStage) => (data?.items ?? []).filter((i) => i.stage === s);

  return (
    <div className={styles.page}>
      <PageHeader
        title="Enquiries"
        subtitle={data ? `${data.schoolName}${data.year ? ` · ${data.year.name}` : ''}` : undefined}
        breadcrumb={isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Enquiries' }] : undefined}
        actions={
          data && (
            <div className={styles.pageActions}>
              <Button variant="secondary" iconLeft={<Share2 size={16} aria-hidden="true" />} onClick={() => setSharing(true)} disabled={!data.can.share} title={data.can.share ? undefined : (reason ?? 'Your role cannot share the enquiry link.')}>
                Share enquiry link
              </Button>
              <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)} disabled={!data.can.add} title={data.can.add ? undefined : (reason ?? 'Your role cannot add enquiries.')}>
                Add enquiry
              </Button>
            </div>
          )
        }
      />

      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.open && <Alert tone="warning">{ADMISSIONS_CLOSED_BANNER}</Alert>}
            {!data.year && (
              <Alert tone="info" action={<Link to={`${base}/settings`}>Open admission settings</Link>}>
                Choose the academic year you are admitting for.
              </Alert>
            )}
            {data.year && data.options.classes.length === 0 && <Alert tone="info">{NO_CLASSES_IN_YEAR(data.year.name)}</Alert>}

            {data.sources.length > 0 && (
              <div className={styles.sourceLine}>
                <strong>Sources this season</strong>
                {data.sources.map((s) => (
                  <Badge key={s.source}>
                    {s.source} {s.count}
                  </Badge>
                ))}
              </div>
            )}

            <p className={styles.linkStrip}>
              <Link to={`${base}/follow-ups`}>Follow-ups</Link>
              <Link to={`${base}/applications`}>Applications</Link>
              <Link to={`${base}/register`}>Register a child</Link>
            </p>

            <div className={styles.toolbar}>
              <TextField
                label="Search enquiries"
                hideLabel
                type="search"
                placeholder="Search by child, parent or mobile"
                helper={typed.trim().length > 0 && typed.trim().length < SEARCH_MIN ? `Type at least ${SEARCH_MIN} letters to search.` : undefined}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                prefixNode={<Search size={16} aria-hidden="true" />}
              />
              <div className={styles.filters}>
                <Select label="Class wanted" value={classKey} onChange={(e) => setClassKey(e.target.value)} options={[{ value: '', label: 'All classes' }, ...data.options.classes.map((c) => ({ value: c.key, label: c.label }))]} />
                <Select label="Owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} options={[{ value: '', label: 'All owners' }, ...data.options.owners.map((o) => ({ value: o.staffId, label: o.name }))]} />
                <Select label="Source" value={source} onChange={(e) => setSource(e.target.value)} options={[{ value: '', label: 'All sources' }, ...data.options.sources.map((s) => ({ value: s, label: s }))]} />
                <div className={styles.inline}>
                  <Button variant={dueOnly ? 'primary' : 'secondary'} aria-pressed={dueOnly} onClick={() => setDueOnly(!dueOnly)}>
                    Follow-ups due ({data.dueCount})
                  </Button>
                  {filtered && (
                    <Button variant="ghost" onClick={reset}>
                      Clear filters
                    </Button>
                  )}
                </div>
              </div>
            </div>

            <div role="region" aria-label="Enquiry board" aria-busy={isFetching} className={styles.stack}>
              {data.total === 0 ? (
                <Card>
                  <EmptyState
                    icon={Inbox}
                    title="No enquiries yet. Add the first one or share the enquiry link."
                    actions={
                      <div className={styles.inline}>
                        <Button variant="secondary" onClick={() => setSharing(true)} disabled={!data.can.share} title={data.can.share ? undefined : reason}>
                          Share enquiry link
                        </Button>
                        <Button onClick={() => setAdding(true)} disabled={!data.can.add} title={data.can.add ? undefined : reason}>
                          Add enquiry
                        </Button>
                      </div>
                    }
                  >
                    A new season starts with an empty board.
                  </EmptyState>
                </Card>
              ) : data.items.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={Search}
                    title="No enquiries match."
                    actions={
                      <Button variant="secondary" onClick={reset}>
                        Clear filters
                      </Button>
                    }
                  >
                    {dueOnly ? 'Nobody is waiting for a follow-up with these filters.' : 'Change the filters or the search.'}
                  </EmptyState>
                </Card>
              ) : (
                <>
                  <div className={styles.tabsOnly}>
                    <Tabs
                      label="Enquiry stages"
                      value={stage}
                      onChange={(id) => setStage(id as EnquiryStage)}
                      items={ENQUIRY_STAGES.map((s) => ({ id: s, label: ENQUIRY_STAGE_LABELS[s], count: data.stageCounts[s] }))}
                    />
                    <div role="tabpanel" aria-label={ENQUIRY_STAGE_LABELS[stage]} className={styles.cardList}>
                      {itemsOf(stage).length === 0 ? <p className={styles.columnEmpty}>No enquiries in {ENQUIRY_STAGE_LABELS[stage]}.</p> : itemsOf(stage).map((item) => <EnquiryCard key={item.id} schoolId={schoolId} item={item} />)}
                    </div>
                  </div>
                  <div className={styles.columnsOnly}>
                    {ENQUIRY_STAGES.map((s) => (
                      <section key={s} className={styles.column} aria-labelledby={`col-${s}`}>
                        <h2 id={`col-${s}`} className={styles.columnHead}>
                          {ENQUIRY_STAGE_LABELS[s]}
                          <Badge>{data.stageCounts[s]}</Badge>
                        </h2>
                        {itemsOf(s).length === 0 ? <p className={styles.columnEmpty}>None</p> : itemsOf(s).map((item) => <EnquiryCard key={item.id} schoolId={schoolId} item={item} />)}
                      </section>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </QueryState>

      {adding && data && <AddEnquiryDrawer schoolId={schoolId} board={data} onClose={() => setAdding(false)} />}
      {sharing && <ShareLinkModal schoolId={schoolId} onClose={() => setSharing(false)} />}
    </div>
  );
}
