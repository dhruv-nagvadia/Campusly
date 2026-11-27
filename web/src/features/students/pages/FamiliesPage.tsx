import { Search, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { FamilyRowDto } from '@/api/dto/students';
import { useGetFamiliesQuery } from '@/api/endpoints/students';
import { QueryState } from '@/components/layout/QueryState';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, TextField, type Column } from '@/components/ui';
import { SEARCH_MIN, STUDENT_STATUS_LABELS } from '@/domain/students';
import { formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../students.module.css';

const PAGE_SIZE = 25;

/** Flow 9, screen 12: families of one school. Answer a parent quickly and see the families with two or more children here. */
export function FamiliesPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Families');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(typed.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [typed]);

  const searching = search.length >= SEARCH_MIN;
  const { data, isLoading, isFetching, error, refetch } = useGetFamiliesQuery({ schoolId, q: searching ? search : '', page });
  const total = data?.total ?? 0;
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  const mobileText = (m: string) => (m.replace(/\D/g, '').length === 10 ? formatMobile(m) : m);

  const guardiansCell = (f: FamilyRowDto) => (
    <span className={styles.docName}>
      {f.guardians.map((g) => (
        <span key={`${g.name}-${g.mobile}`}>
          {g.name} <span className={styles.docMeta}>({g.relation}) {mobileText(g.mobile)}</span> {g.primary && <Badge tone="accent">Primary</Badge>}
        </span>
      ))}
    </span>
  );

  const childrenCell = (f: FamilyRowDto) => (
    <span className={styles.childLinks}>
      {f.children.map((c) => (
        <Link key={c.id} to={`/schools/${schoolId}/students/${c.id}`} className={styles.childLink} onClick={(e) => e.stopPropagation()}>
          {c.name} · {c.divisionLabel ?? c.classLabel}
          {c.status !== 'active' ? ` · ${STUDENT_STATUS_LABELS[c.status]}` : ''}
        </Link>
      ))}
    </span>
  );

  const columns: Column<FamilyRowDto>[] = [
    {
      key: 'family',
      header: 'Family',
      cell: (f) => (
        <span className={styles.docName}>
          <strong>{f.name}</strong>
          <span className={styles.docMeta}>{f.id}</span>
        </span>
      ),
    },
    { key: 'guardians', header: 'Guardians', cell: guardiansCell },
    { key: 'children', header: 'Children here', cell: childrenCell },
    { key: 'address', header: 'Address', cell: (f) => f.address || '-' },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Families"
        subtitle={data?.schoolName}
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Students', to: `/schools/${schoolId}/students` }, { label: 'Families' }]}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            <div className={styles.statGrid3}>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.families}</span>
                <span className={styles.statLabel}>Families</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.multiple}</span>
                <span className={styles.statLabel}>With 2 or more children here</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.guardians}</span>
                <span className={styles.statLabel}>Guardians</span>
              </div>
            </div>

            <TextField
              label="Search families"
              hideLabel
              type="search"
              placeholder="Search by guardian name, child name or mobile"
              helper={
                typed.trim().length > 0 && typed.trim().length < SEARCH_MIN
                  ? `Type at least ${SEARCH_MIN} letters to search.`
                  : data.identifiers
                    ? undefined
                    : 'You can find a parent by the full 10-digit mobile number.'
              }
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              prefixNode={<Search size={16} aria-hidden="true" />}
            />

            <div role="region" aria-label="Family list" className={styles.stack} aria-busy={isFetching}>
              {total === 0 ? (
                <Card>
                  {searching ? (
                    <EmptyState
                      icon={Search}
                      title="No families match."
                      actions={
                        <Button variant="secondary" onClick={() => setTyped('')}>
                          Clear search
                        </Button>
                      }
                    >
                      Try a different name or mobile number.
                    </EmptyState>
                  ) : (
                    <EmptyState icon={Users} title="No families yet.">
                      A family appears here when the first student is added.
                    </EmptyState>
                  )}
                </Card>
              ) : (
                <>
                  <div className={styles.wideTableOnly}>
                    <DataTable caption="Families" columns={columns} rows={data.items} rowKey={(f) => f.id} />
                  </div>
                  <div className={styles.wideCardsOnly}>
                    {data.items.map((f) => (
                      <div key={f.id} className={styles.familyRow}>
                        <span className={styles.docName}>
                          <strong>{f.name}</strong>
                          <span className={styles.docMeta}>{f.id}</span>
                        </span>
                        {guardiansCell(f)}
                        {childrenCell(f)}
                        {f.address && <span className={styles.docMeta}>{f.address}</span>}
                      </div>
                    ))}
                  </div>
                  <div className={styles.pager}>
                    <span className={styles.muted}>
                      Showing {from} to {to} of {total}
                    </span>
                    <span className={styles.pagerButtons}>
                      <Button variant="secondary" onClick={() => setPage(page - 1)} disabled={page <= 1}>
                        Previous
                      </Button>
                      <Button variant="secondary" onClick={() => setPage(page + 1)} disabled={to >= total}>
                        Next
                      </Button>
                    </span>
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
