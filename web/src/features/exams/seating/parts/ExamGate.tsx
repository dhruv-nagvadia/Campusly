import { CalendarClock } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SeatingExamChoiceDto, SeatingExamChoicesDto } from '@/api/dto/examSeating';
import { useGetSeatingExamChoicesQuery } from '@/api/endpoints/examSeating';
import { ButtonLink, EmptyState, PageHeader } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { examsPath } from '../../examsUi';
import { SeatingExamPicker } from './SeatingExamPicker';
import { refused, SeatingQueryState } from './SeatingQueryState';
import { useParamSetter } from './useParamSetter';

export interface GateContext {
  choices: SeatingExamChoicesDto;
  exam: SeatingExamChoiceDto;
  examId: string;
  params: URLSearchParams;
  setParam: (changes: Record<string, string | null>, replace?: boolean) => void;
  /** The exam (and year) pickers, for the page to place under its header. */
  picker: ReactNode;
}

interface GateProps {
  schoolId: string;
  title: string;
  subtitle: string;
  children: (ctx: GateContext) => ReactNode;
}

/**
 * The part a15, a16 and a18 share: reads `?exam=` and `?year=`, asks `GET /seating-choices`, and shows the loading, refused, error and "no exam has dated
 * papers yet" states before the page itself. Without `?exam=` the exam to open first is the one the server names.
 */
export function ExamGate({ schoolId, title, subtitle, children }: GateProps) {
  const [params, setParam] = useParamSetter();
  const yearId = params.get('year') ?? undefined;
  const { data, isLoading, error, refetch } = useGetSeatingExamChoicesQuery({ schoolId, ...(yearId ? { yearId } : {}) });
  const wanted = params.get('exam');
  const exam = data ? (data.exams.find((e) => e.id === wanted) ?? data.exams.find((e) => e.id === data.defaultExamId) ?? data.exams[0]) : undefined;
  return (
    <>
      {(!data || refused(error) || !exam) && <PageHeader title={title} subtitle={subtitle} breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: title }]} />}
      <SeatingQueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && !exam && (
          <EmptyState
            icon={CalendarClock}
            title={data.emptyText ?? SEATING_TEXTS.noExam}
            actions={
              <ButtonLink to={examsPath(schoolId)} variant="secondary">
                Open exams
              </ButtonLink>
            }
          />
        )}
        {data &&
          exam &&
          children({
            choices: data,
            exam,
            examId: exam.id,
            params,
            setParam,
            picker: <SeatingExamPicker choices={data} examId={exam.id} onExam={(id) => setParam({ exam: id, sitting: null, date: null, dialog: null })} onYear={(y) => setParam({ year: y, exam: null, sitting: null, date: null, dialog: null })} />,
          })}
      </SeatingQueryState>
    </>
  );
}
