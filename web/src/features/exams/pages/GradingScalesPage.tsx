import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { GradingListDto } from '@/api/dto/exams';
import { useGetGradingSchemesQuery } from '@/api/endpoints/exams';
import { Alert, Button, EmptyState, PageHeader } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { EXAM_TEXTS, type GradingType } from '@/domain/exams';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { AddScaleDialog } from '../parts/AddScaleDialog';
import { ExamQueryState, isDenied } from '../parts/ExamQueryState';
import { ExamTabs, ExamYearSelect } from '../parts/ExamTabs';
import { ScaleCards } from '../parts/ScaleCards';
import { ScaleEditor } from '../parts/ScaleEditor';
import styles from '../grading.module.css';
import page from '../exams.module.css';

const SUBTITLE = 'How marks become grades, and the pass mark.';

/** Flow 15a-1, screen a4: the grading scales of a year and the editor of one scale. The Principal changes and marks Ready; others read. */
export function GradingScalesPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Grading scales');
  const [params, setParams] = useSearchParams();
  const yearId = params.get('year') ?? undefined;
  const { data, isLoading, error, refetch } = useGetGradingSchemesQuery({ schoolId, yearId });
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
      { replace: false },
    );
  return (
    <div className={page.page}>
      {(!data || isDenied(error)) && <PageHeader title="Grading scales" subtitle={SUBTITLE} />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <GradingView schoolId={schoolId} data={data} scheme={params.get('scheme')} setParam={setParam} />}
      </ExamQueryState>
    </div>
  );
}

function GradingView({ schoolId, data, scheme, setParam }: { schoolId: string; data: GradingListDto; scheme: string | null; setParam: (c: Record<string, string | null>) => void }) {
  const [adding, setAdding] = useState(false);
  const [fresh, setFresh] = useState<{ name: string; type: GradingType }>({ name: '', type: 'five_point' });
  const { year } = data;
  const isNew = scheme === 'new';
  const selected = !isNew && scheme ? (data.schemes.find((s) => s.id === scheme) ?? null) : null;
  const editing = isNew || selected !== null;

  return (
    <>
      <PageHeader
        title="Grading scales"
        subtitle={SUBTITLE}
        actions={
          <Button iconLeft={<Plus size={16} aria-hidden="true" />} disabled={!data.can.create} title={data.can.create ? undefined : (data.readOnlyReason ?? EXAM_TEXTS.principalOnlyGrading)} onClick={() => setAdding(true)}>
            Add a scale
          </Button>
        }
      />
      <ExamTabs schoolId={schoolId} active="grading" viewSetup yearId={year.id} />
      <div className={page.yearRow}>
        <ExamYearSelect years={data.years} value={year.id} onChange={(id) => setParam({ year: id, scheme: null })} />
      </div>
      {data.readOnlyReason && <Alert tone={year.status === 'closed' && !year.reopened ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}
      {scheme && !isNew && !selected && <Alert tone="info">That scale was not found. Choose one from the list.</Alert>}

      {data.schemes.length === 0 && !isNew ? (
        <EmptyState
          title={`No grading scales in ${year.name} yet.`}
          actions={
            <Button disabled={!data.can.create} title={data.can.create ? undefined : (data.readOnlyReason ?? EXAM_TEXTS.principalOnlyGrading)} onClick={() => setAdding(true)}>
              Add a scale
            </Button>
          }
        >
          {`${EXAM_TEXTS.starterNote} Start from one of the starter scales or make your own.`}
        </EmptyState>
      ) : (
        <div className={styles.layout}>
          <div className={cn(page.stack, editing && styles.hideNarrow)}>
            <ScaleCards schemes={data.schemes} selectedId={selected?.id ?? null} onPick={(id) => setParam({ scheme: id })} />
          </div>
          {editing ? (
            <ScaleEditor
              key={isNew ? `new-${fresh.name}-${fresh.type}` : (selected?.id ?? 'none')}
              schoolId={schoolId}
              yearId={year.id}
              scheme={selected}
              fresh={fresh}
              data={data}
              onCreated={(id, allow) => {
                allow();
                setParam({ scheme: id });
              }}
              onDeleted={(allow) => {
                allow();
                setParam({ scheme: null });
              }}
              onClose={() => setParam({ scheme: null })}
            />
          ) : (
            <p className={cn(page.muted, styles.hideNarrow)}>Choose a scale to see its bands.</p>
          )}
        </div>
      )}

      {adding && (
        <AddScaleDialog
          schoolId={schoolId}
          yearId={year.id}
          presets={data.presets}
          nameMax={data.limits.nameMax}
          onClose={() => setAdding(false)}
          onScratch={(name, type) => {
            setFresh({ name, type });
            setAdding(false);
            setParam({ scheme: 'new' });
          }}
          onAdded={(id) => {
            setAdding(false);
            setParam({ scheme: id });
          }}
        />
      )}
    </>
  );
}
