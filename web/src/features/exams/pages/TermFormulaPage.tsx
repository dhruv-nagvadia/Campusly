import { useSearchParams } from 'react-router-dom';
import type { FormulaOverviewDto } from '@/api/dto/exams';
import { useGetFormulaOverviewQuery, useGetTermFormulaQuery } from '@/api/endpoints/exams';
import { Alert, EmptyState, PageHeader, Select, Skeleton, Tabs } from '@/components/ui';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { EXAM_TEXTS } from '@/domain/exams';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { ExamQueryState, isDenied } from '../parts/ExamQueryState';
import { ExamTabs, ExamYearSelect } from '../parts/ExamTabs';
import { FormulaEditor } from '../parts/FormulaEditor';
import { SETUP_WORD } from '../examsUi';
import styles from '../formula.module.css';
import page from '../exams.module.css';

const SUBTITLE = 'How the exams of a term make the term total.';

/** Flow 15a-1, screen a5: group chips, term tabs, the formula card and the calculator. */
export function TermFormulaPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Term formula');
  const [params, setParams] = useSearchParams();
  const yearId = params.get('year') ?? undefined;
  const { data, isLoading, error, refetch } = useGetFormulaOverviewQuery({ schoolId, yearId });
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
      {(!data || isDenied(error)) && <PageHeader title="Term formula" subtitle={SUBTITLE} />}
      <ExamQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={10}>
        {data && <FormulaView schoolId={schoolId} data={data} group={params.get('group')} term={params.get('term')} setParam={setParam} />}
      </ExamQueryState>
    </div>
  );
}

function FormulaView({ schoolId, data, group, term, setParam }: { schoolId: string; data: FormulaOverviewDto; group: string | null; term: string | null; setParam: (c: Record<string, string | null>) => void }) {
  const { year } = data;
  const chosen = data.groups.find((g) => g.group.id === group && !g.noFormalExams) ?? data.groups.find((g) => g.inScope && !g.noFormalExams) ?? data.groups.find((g) => !g.noFormalExams);
  const tabValue = (t: { termId: string | null }) => t.termId ?? 'year';
  const tab = chosen?.tabs.find((t) => tabValue(t) === term) ?? chosen?.tabs[0];
  const termParam = tab ? tabValue(tab) : null;
  const yearTabMissing = term === 'year' && !!chosen && !chosen.tabs.some((t) => t.termId === null);
  const q = useGetTermFormulaQuery({ schoolId, yearId: year.id, groupId: chosen?.group.id ?? '', termId: termParam ?? '' }, { skip: !chosen || !termParam });
  const pick = (changes: Record<string, string | null>) => setParam(changes);

  return (
    <>
      <PageHeader title="Term formula" subtitle={SUBTITLE} />
      <ExamTabs schoolId={schoolId} active="formula" viewSetup yearId={year.id} />
      <div className={page.yearRow}>
        <ExamYearSelect years={data.years} value={year.id} onChange={(id) => pick({ year: id, group: null, term: null })} />
      </div>
      {data.readOnlyReason && <Alert tone={year.status === 'closed' && !year.reopened ? 'warning' : 'info'}>{data.readOnlyReason}</Alert>}

      {data.groups.length === 0 ? (
        <EmptyState title="No exam groups yet.">Exam groups are set in Exam settings.</EmptyState>
      ) : (
        <>
          <ul className={styles.chips} aria-label="Exam groups">
            {data.groups.map((g) => {
              const on = chosen?.group.id === g.group.id;
              const off = g.noFormalExams;
              return (
                <li key={g.group.id}>
                  <button type="button" className={cn(styles.chip, on && styles.chipOn, (off || !g.inScope) && !on && styles.chipOff)} aria-pressed={on} disabled={off} onClick={() => pick({ group: g.group.id, term: null })}>
                    <span className={styles.chipName}>{g.group.name}</span>
                    <span className={styles.chipSub}>{off ? EXAM_TEXTS.noExamsForClass(g.group.name) : !g.inScope ? EXAM_TEXTS.outOfScope : g.classText}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {chosen && chosen.tabs.length > 0 && (
            <>
              <div className={styles.tabsWide}>
                <Tabs label="Terms" value={termParam ?? ''} items={chosen.tabs.map((t) => ({ id: tabValue(t), label: `${t.label}: ${SETUP_WORD[t.status]}` }))} onChange={(id) => pick({ term: id })} />
              </div>
              <div className={styles.tabsNarrow}>
                <Select label="Term" value={termParam ?? ''} onChange={(e) => pick({ term: e.target.value })} options={chosen.tabs.map((t) => ({ value: tabValue(t), label: `${t.label}: ${SETUP_WORD[t.status]}` }))} />
              </div>
              {tab?.text && tab.status !== 'ready' && <p className={page.small}>{tab.text}</p>}
            </>
          )}

          {chosen && chosen.tabs.length > 0 && !chosen.tabs.some((t) => t.termId === null) && <p className={page.small}>This year has one term, so there is no Year formula.</p>}
          {yearTabMissing && <Alert tone="info">This year has one term, so there is no Year formula.</Alert>}

          {chosen && termParam && (
            <ExamQueryState loading={q.isLoading} error={q.error} retry={() => void q.refetch()} lines={8}>
              {q.data ? <FormulaEditor key={`${year.id}:${chosen.group.id}:${termParam}`} schoolId={schoolId} yearId={year.id} formula={q.data} readOnlyOnPage={chosen.inScope ? null : EXAM_TEXTS.outOfScope} /> : <Skeleton lines={4} />}
            </ExamQueryState>
          )}
          {!chosen && <EmptyState title="No exam group has formal exams.">Pre-primary groups have no formal exams, so they have no formula.</EmptyState>}
        </>
      )}
    </>
  );
}
