import { CalendarDays, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { YearListDto, YearListItemDto } from '@/api/dto/academic';
import { useGetYearsQuery } from '@/api/endpoints/academic';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, DataTable, EmptyState, PageHeader, type Column } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { YearBadge } from '../parts/YearBadge';
import { YearDrawer } from '../parts/YearDrawer';
import styles from '../academic.module.css';

/** Flow 6, screen 1: The academic years of one school. */
export function YearsPage() {
  const { schoolId } = useSchoolArea();
  const { data, isLoading, error, refetch } = useGetYearsQuery(schoolId);
  useDocumentTitle('Academic years');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={5}>
        {data && <Years data={data} />}
      </QueryState>
    </div>
  );
}

function Years({ data }: { data: YearListDto }) {
  const { schoolId, isTrust } = useSchoolArea();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const open = (y: YearListItemDto) => `/schools/${schoolId}/years/${y.id}`;

  const columns: Column<YearListItemDto>[] = [
    {
      key: 'name',
      header: 'Academic year',
      cell: (y) => (
        <Link className={styles.link} to={open(y)}>
          {y.name}
        </Link>
      ),
    },
    { key: 'status', header: 'Status', cell: (y) => <YearBadge status={y.status} reopened={y.reopened} /> },
    { key: 'dates', header: 'Dates', cell: (y) => `${formatDate(y.start)} to ${formatDate(y.end)}` },
    { key: 'terms', header: 'Terms', align: 'right', cell: (y) => y.termCount },
    { key: 'days', header: 'School days', align: 'right', cell: (y) => y.schoolDays },
    { key: 'holidays', header: 'Holidays', align: 'right', cell: (y) => y.holidayCount },
    { key: 'classes', header: 'Classes', align: 'right', cell: (y) => y.classCount },
  ];

  return (
    <>
      <PageHeader
        title="Academic years"
        subtitle={data.schoolName}
        breadcrumb={isTrust ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }, { label: 'Academic years' }] : undefined}
        actions={
          data.can.create && (
            <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
              Add academic year
            </Button>
          )
        }
      />
      {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}

      {data.years.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title="No academic year yet."
            actions={
              data.can.create ? (
                <Button iconLeft={<Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>
                  Add academic year
                </Button>
              ) : undefined
            }
          >
            The year holds the classes, the calendar and everything else the school does. Add the first one to start.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className={styles.wideTableOnly}>
            <Card padded={false}>
              <DataTable caption="Academic years" columns={columns} rows={data.years} rowKey={(y) => y.id} onRowClick={(y) => void navigate(open(y))} />
            </Card>
          </div>
          <div className={styles.wideCardsOnly}>
            {data.years.map((y) => (
              <Link key={y.id} to={open(y)} className={styles.itemCard}>
                <div className={styles.itemHead}>
                  <span className={styles.nameLine}>{y.name}</span>
                  <YearBadge status={y.status} reopened={y.reopened} />
                </div>
                <span className={styles.docMeta}>
                  {formatDate(y.start)} to {formatDate(y.end)}
                </span>
                <span className={styles.docMeta}>
                  {y.schoolDays} school days · {y.holidayCount} holidays · {y.classCount} classes
                </span>
              </Link>
            ))}
          </div>
        </>
      )}

      {adding && <YearDrawer schoolId={schoolId} schoolName={data.schoolName} list={data} onClose={() => setAdding(false)} onDone={(id) => void navigate(`/schools/${schoolId}/years/${id}`)} />}
    </>
  );
}
