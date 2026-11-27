import { SearchX, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useGetCoverageReportQuery } from '@/api/endpoints/syllabusProgress';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, EmptyState, PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { istDay } from '../../fees/parts/today';
import { progressPath, TRUST_SYLLABUS_PATH } from '../progressUi';
import { BoardFilterBar } from '../parts/BoardFilterBar';
import { filterArgs, useBoardFilters } from '../parts/boardFilters';
import { ReportActions } from '../parts/ReportActions';
import { ReportSheet } from '../parts/ReportSheet';
import { ReportSyllabusCard } from '../parts/ReportSyllabusCard';
import styles from '../report.module.css';

const serverAsOfError = (e: unknown): string | null => (isApiError(e) ? (e.data.fields?.asOf ?? null) : null);

/** Flow 14c-2, screen c10: the coverage report with its filters, CSV and print, and the syllabus sheet download. */
export function CoverageReportPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Syllabus coverage report');
  const { filters, go, clear, filtered } = useBoardFilters();
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, isLoading, isFetching, error, refetch } = useGetCoverageReportQuery(filterArgs(schoolId, filters, true), { skip: schoolId === '' });

  const denied = isApiError(error) && error.status === 403 && !data;
  const asOfError = serverAsOfError(error);
  const hasRows = !!data && data.rows.length > 0;
  const exportBlock = !data ? null : !data.can.export ? (data.readOnlyReason ?? 'Your role cannot export this report.') : !hasRows ? 'There is nothing to export for these filters.' : null;

  const back = isTrust ? { label: 'Syllabus', to: TRUST_SYLLABUS_PATH } : { label: 'Syllabus progress', to: progressPath(schoolId) };

  return (
    <div className={styles.page}>
      <div className={`${styles.screenPart} no-print`}>
        <PageHeader
          title="Syllabus coverage report"
          subtitle="Coverage by class and subject, to print or save as a file."
          breadcrumb={[back, { label: 'Coverage report' }]}
          actions={
            data && (
              <div className={styles.headerActions}>
                <ReportActions schoolId={schoolId} filters={filters} asOf={data.asOf} disabled={exportBlock !== null} onError={setActionError} />
              </div>
            )
          }
        />
        {denied && (
          <EmptyState icon={ShieldX} tone="warning" title="You cannot see this page.">
            {errorMessage(error)}
          </EmptyState>
        )}
        {!denied && (
          <>
            {exportBlock && data && <p className={styles.muted}>{exportBlock}</p>}
            {data?.readOnlyReason && data.can.export && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {actionError && <Alert tone="danger">{actionError}</Alert>}
            {error && data && !asOfError && (
              <Alert tone="danger" title="We could not refresh this" action={<Button size="sm" variant="secondary" onClick={() => void refetch()}>Try again</Button>}>
                {errorMessage(error)}
              </Alert>
            )}
            {data && (
              <Card padded={false}>
                <BoardFilterBar label="Filter the report" options={data.filters} filters={filters} onChange={go} onClear={clear} filtered={filtered} today={istDay()} asOfError={asOfError} />
              </Card>
            )}
          </>
        )}
      </div>
      {!denied && (
        <div aria-busy={isFetching || undefined}>
          {!data && asOfError ? (
            <Alert tone="danger" title="We could not use that date" action={<Button size="sm" variant="secondary" onClick={clear}>Clear filters</Button>}>
              {asOfError}
            </Alert>
          ) : (
            <QueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
              {data &&
                (!hasRows && data.noTeacher.length === 0 ? (
                  <Card>
                    {filtered ? (
                      <EmptyState icon={SearchX} title="No division-subject matches.">
                        <Button variant="secondary" size="sm" onClick={clear}>
                          Clear filters
                        </Button>
                      </EmptyState>
                    ) : (
                      <EmptyState icon={SearchX} title="No class has a published syllabus yet.">
                        The report lists a division-subject once its syllabus is published and a teacher is allotted.
                      </EmptyState>
                    )}
                  </Card>
                ) : (
                  <ReportSheet report={data} />
                ))}
            </QueryState>
          )}
        </div>
      )}
      {!denied && data && <ReportSyllabusCard schoolId={schoolId} />}
    </div>
  );
}
