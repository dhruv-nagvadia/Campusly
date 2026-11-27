import { CalendarClock, ClipboardList, DoorOpen, Download, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { SeatingBoardDto } from '@/api/dto/examSeating';
import { useExportSeatingMutation, useGetSeatingBoardQuery } from '@/api/endpoints/examSeating';
import { Alert, Badge, Button, ButtonLink, EmptyState, PageHeader, useToast } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { MIX_MODE_LABELS } from '@/domain/exams';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { examSettingsPath, examsPath } from '../../examsUi';
import { ExamGate } from '../parts/ExamGate';
import { SeatingQueryState } from '../parts/SeatingQueryState';
import { SittingList } from '../parts/SittingList';
import { SittingPanel } from '../parts/SittingPanel';
import { dutiesPath, plural, seatingPrintPath } from '../seatingUi';
import styles from '../seating.module.css';

const BOM = '﻿';

/**
 * Flow 15a-3, screen a15 (route `/schools/:schoolId/exams/seating`): the sittings of an exam and the seating plan of one sitting. The address keeps the
 * choices: `?exam=<examId>&sitting=<key>&dialog=generate|rooms|move|replace|final` (`student`, `room` and `seat` fill the Move and Replace dialogs).
 */
export function SeatingPlanPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Seating plan');
  return (
    <div className={styles.page}>
      <ExamGate schoolId={schoolId} title="Seating plan" subtitle="Who sits in which room and at which seat, for each sitting of an exam.">
        {({ examId, picker, params, setParam }) => <BoardView schoolId={schoolId} examId={examId} picker={picker} params={params} setParam={setParam} />}
      </ExamGate>
    </div>
  );
}

interface ViewProps {
  schoolId: string;
  examId: string;
  picker: ReactNode;
  params: URLSearchParams;
  setParam: (changes: Record<string, string | null>, replace?: boolean) => void;
}

function BoardView({ schoolId, examId, picker, params, setParam }: ViewProps) {
  const { data, isLoading, error, refetch } = useGetSeatingBoardQuery({ schoolId, examId });
  return (
    <>
      {!data && <PageHeader title="Seating plan" subtitle="Who sits in which room and at which seat, for each sitting of an exam." breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: 'Seating plan' }]} />}
      <SeatingQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <Board schoolId={schoolId} examId={examId} board={data} picker={picker} params={params} setParam={setParam} />}
      </SeatingQueryState>
    </>
  );
}

/** "Two classes in a room (alternate rows). Each student gets a seat number. 2 invigilators in a room." */
export const ruleLine = (s: SeatingBoardDto['settings']): string =>
  `${MIX_MODE_LABELS[s.mixMode]}. ${s.seatMode === 'seat_number' ? 'Each student gets a seat number.' : 'Students get a room, not a seat number.'} ${plural(s.invigilators, 'invigilator')} in a room.`;

function Board({ schoolId, examId, board, picker, params, setParam }: ViewProps & { board: SeatingBoardDto }) {
  const toast = useToast();
  const [exportSeats, exporting] = useExportSeatingMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const { can } = board;
  const sittingParam = params.get('sitting');
  const open = board.sittings.find((s) => s.key === sittingParam);
  const fallback = board.sittings.find((s) => !s.over) ?? board.sittings[board.sittings.length - 1];
  const active = open ?? fallback;
  const printWhy = 'Only the exam cell and the office can print room lists and door notices.';

  const exportCsv = async () => {
    setProblem(null);
    try {
      const res = await exportSeats({ schoolId, examId, body: {} }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  const printLink = (kind: 'room_list' | 'door_notice') => seatingPrintPath(schoolId, `exam=${examId}&kind=${kind}${active ? `&sitting=${active.key}` : ''}`);

  return (
    <>
      <PageHeader
        title="Seating plan"
        subtitle={`${board.exam.name}, ${board.exam.termName}. ${board.exam.yearName}.`}
        breadcrumb={[{ label: 'Exams', to: examsPath(schoolId, `year=${board.exam.yearId}`) }, { label: 'Seating plan' }]}
        actions={
          <div className={styles.headActions}>
            {can.print ? (
              <>
                <ButtonLink to={printLink('room_list')} variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />}>
                  Room lists
                </ButtonLink>
                <ButtonLink to={printLink('door_notice')} variant="secondary" iconLeft={<DoorOpen size={16} aria-hidden="true" />}>
                  Door notices
                </ButtonLink>
              </>
            ) : (
              <>
                <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled title={printWhy}>
                  Room lists
                </Button>
                <Button variant="secondary" iconLeft={<DoorOpen size={16} aria-hidden="true" />} disabled title={printWhy}>
                  Door notices
                </Button>
              </>
            )}
            {can.duties && (
              <ButtonLink to={dutiesPath(schoolId, `exam=${examId}`)} variant="secondary" iconLeft={<ClipboardList size={16} aria-hidden="true" />}>
                Invigilation duties
              </ButtonLink>
            )}
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting.isLoading} disabled={!can.export} title={can.export ? undefined : 'Only the exam cell and the office can export the seat list.'} onClick={() => void exportCsv()}>
              Export CSV
            </Button>
          </div>
        }
      />
      {picker}
      <p className={styles.ruleLine}>
        {ruleLine(board.settings)}
        {can.generate && (
          <>
            {' '}
            <Link to={examSettingsPath(schoolId)} className={styles.link}>
              Change in Exam settings
            </Link>
          </>
        )}
      </p>
      {board.readOnlyReason && <Alert tone="info">{board.readOnlyReason}</Alert>}
      {board.scope === 'own_division' && <Alert tone="info">{`${SEATING_TEXTS.classTeacherOwn}${board.ownDivisions.length > 0 ? ` (${board.ownDivisions.join(', ')})` : ''}`}</Alert>}
      {problem && <Alert tone="danger">{problem}</Alert>}

      {board.sittings.length === 0 || !active ? (
        <EmptyState
          icon={CalendarClock}
          title={board.noSittingsText ?? SEATING_TEXTS.noSittings}
          actions={
            <ButtonLink to={examsPath(schoolId, `year=${board.exam.yearId}`)} variant="secondary">
              Open exams
            </ButtonLink>
          }
        />
      ) : (
        <>
          <div className={styles.tags} aria-label="Plans of the exam">
            <Badge tone="neutral">{plural(board.totals.sittings, 'sitting')}</Badge>
            <Badge tone="success">{`${board.totals.final} final`}</Badge>
            <Badge tone="warning">{`${board.totals.draft} draft`}</Badge>
            <Badge tone={board.totals.withoutPlan > 0 ? 'danger' : 'neutral'}>{`${board.totals.withoutPlan} without a plan`}</Badge>
            {board.totals.stale > 0 && <Badge tone="danger">{`${board.totals.stale} need a new plan`}</Badge>}
          </div>
          <div className={styles.layout}>
            <SittingList sittings={board.sittings} activeKey={active.key} onOpen={(key) => setParam({ sitting: key, dialog: null }, false)} hideNarrow={!!open} />
            <SittingPanel
              schoolId={schoolId}
              examId={examId}
              board={board}
              sitting={active}
              params={params}
              setParam={setParam}
              hideNarrow={!open}
              onBack={() => setParam({ sitting: null, dialog: null }, false)}
            />
          </div>
        </>
      )}
    </>
  );
}
