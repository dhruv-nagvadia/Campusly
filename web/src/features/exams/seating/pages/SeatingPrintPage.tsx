import { ArrowLeft, Printer } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { SeatingPrintKind } from '@/api/dto/examSeating';
import { useGetDutyRosterQuery, useGetSeatingBoardQuery, useGetSeatingPlanQuery, useGetSeatingPrintQuery, useLogSeatingPrintMutation } from '@/api/endpoints/examSeating';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Select, Tabs } from '@/components/ui';
import { SEATING_PRINT_KIND_LABELS, SEATING_TEXTS } from '@/domain/examSeating';
import { selectActiveWorkspace, selectSession } from '@/features/session/sessionSlice';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { examsPath } from '../../examsUi';
import { dayText } from '../../sheet/sheetUi';
import { ExamGate } from '../parts/ExamGate';
import { DoorNoticeSheet, RoomListSheet, RosterSheet } from '../parts/PrintSheets';
import { SeatingQueryState } from '../parts/SeatingQueryState';
import { dutiesPath, PRINT_KINDS, seatingPath } from '../seatingUi';
import styles from '../seatingPrint.module.css';

/**
 * Flow 15a-3, screen a18 (route `/schools/:schoolId/exams/seating/print`): the room lists, the door notices and the roster as A4 pages. The address keeps the
 * choices: `?exam=<examId>&kind=room_list|door_notice|roster&sitting=<key>&date=<yyyy-mm-dd>&room=<roomId>`. The toolbar is hidden when printing.
 */
export function SeatingPrintPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Room lists and door notices');
  return (
    <div className={styles.page}>
      <ExamGate schoolId={schoolId} title="Room lists and door notices" subtitle="The pages to print for each room, and the invigilation roster.">
        {({ examId, picker, params, setParam }) => <PrintBody schoolId={schoolId} examId={examId} picker={picker} params={params} setParam={setParam} />}
      </ExamGate>
    </div>
  );
}

interface BodyProps {
  schoolId: string;
  examId: string;
  picker: ReactNode;
  params: URLSearchParams;
  setParam: (changes: Record<string, string | null>, replace?: boolean) => void;
}

const kindOf = (v: string | null): SeatingPrintKind => PRINT_KINDS.find((k) => k === v) ?? 'room_list';

function PrintBody({ schoolId, examId, picker, params, setParam }: BodyProps) {
  const kind = kindOf(params.get('kind'));
  const sittingKey = params.get('sitting') ?? undefined;
  const date = params.get('date') ?? undefined;
  const roomId = params.get('room') ?? undefined;
  const isRoster = kind === 'roster';
  const [problem, setProblem] = useState<string | null>(null);
  const [logPrint, logging] = useLogSeatingPrintMutation();
  const [openedAt] = useState(() => Date.now());
  const session = useAppSelector(selectSession);
  const workspace = useAppSelector(selectActiveWorkspace);

  const board = useGetSeatingBoardQuery({ schoolId, examId }, { skip: isRoster });
  const plan = useGetSeatingPlanQuery({ schoolId, examId, sittingKey: sittingKey ?? '' }, { skip: isRoster || !sittingKey });
  const pages = useGetSeatingPrintQuery({ schoolId, examId, kind: kind === 'door_notice' ? 'door_notice' : 'room_list', sittingKey, date: sittingKey ? undefined : date, roomId: sittingKey ? roomId : undefined }, { skip: isRoster });
  const roster = useGetDutyRosterQuery({ schoolId, examId, ...(date ? { date } : {}) }, { skip: !isRoster });
  const active = isRoster ? roster : pages;

  const print = async () => {
    setProblem(null);
    try {
      await logPrint({ schoolId, examId, body: { kind, ...(sittingKey ? { sittingKey } : {}), ...(date ? { date } : {}), ...(roomId ? { roomId } : {}) } }).unwrap();
      window.print();
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  const sittings = board.data?.sittings ?? [];
  const dates = isRoster ? (roster.data?.dates ?? []) : [...new Set(sittings.map((s) => s.date))].map((d) => ({ date: d }));
  const sittingValue = sittingKey ? `k:${sittingKey}` : date ? `d:${date}` : 'all';
  const rooms = plan.data?.plan?.rooms ?? [];
  const printable = isRoster ? !!roster.data && roster.data.can.print : !!pages.data && pages.data.can.print && pages.data.pages.length > 0;
  const printWhy = isRoster ? (roster.data?.can.print ? null : 'Only the exam cell and the office can print the roster.') : pages.data && !pages.data.can.print ? 'Only the exam cell and the office can print this.' : pages.data && pages.data.pages.length === 0 ? (pages.data.emptyText ?? SEATING_TEXTS.noPlan) : null;
  const backTo = isRoster ? dutiesPath(schoolId, `exam=${examId}`) : seatingPath(schoolId, `exam=${examId}${sittingKey ? `&sitting=${sittingKey}` : ''}`);

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={SEATING_PRINT_KIND_LABELS[kind]}
          subtitle={isRoster ? 'The invigilation roster by date and room, with the duties of each teacher.' : kind === 'door_notice' ? 'One page for each door: the room and the roll number ranges, with no names.' : 'One page for each room and sitting: the students in seat order.'}
          breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: isRoster ? 'Invigilation duties' : 'Seating plan', to: backTo }, { label: SEATING_PRINT_KIND_LABELS[kind] }]}
        />
        <div className={styles.toolbar}>
          <Tabs
            label="What to print"
            items={PRINT_KINDS.map((k) => ({ id: k, label: SEATING_PRINT_KIND_LABELS[k] }))}
            value={kind}
            onChange={(k) => setParam({ kind: k, sitting: null, date: null, room: null })}
          />
          {picker}
          <div className={styles.toolbarFields}>
            {isRoster ? (
              <Select
                label="Date"
                value={date ?? 'all'}
                options={[{ value: 'all', label: 'The whole exam' }, ...dates.map((d) => ({ value: d.date, label: dayText(d.date) }))]}
                onChange={(e) => setParam({ date: e.target.value === 'all' ? null : e.target.value })}
              />
            ) : (
              <>
                <Select
                  label="Sitting"
                  value={sittingValue}
                  options={[
                    { value: 'all', label: 'The whole exam' },
                    ...dates.map((d) => ({ value: `d:${d.date}`, label: `All sittings on ${dayText(d.date)}` })),
                    ...sittings.map((s) => ({ value: `k:${s.key}`, label: `${dayText(s.date)}, ${s.timeText}` })),
                  ]}
                  onChange={(e) => {
                    const v = e.target.value;
                    setParam(v.startsWith('k:') ? { sitting: v.slice(2), date: null, room: null } : v.startsWith('d:') ? { sitting: null, date: v.slice(2), room: null } : { sitting: null, date: null, room: null });
                  }}
                />
                <Select
                  label="Room"
                  value={roomId ?? 'all'}
                  disabled={!sittingKey || rooms.length === 0}
                  options={[{ value: 'all', label: 'All rooms' }, ...rooms.map((r) => ({ value: r.roomId, label: r.name }))]}
                  onChange={(e) => setParam({ room: e.target.value === 'all' ? null : e.target.value })}
                  helper={sittingKey ? undefined : 'Choose one sitting to print one room.'}
                />
              </>
            )}
          </div>
          <div className={styles.toolbarButtons}>
            <Button iconLeft={<Printer size={16} aria-hidden="true" />} loading={logging.isLoading} disabled={!printable} title={printWhy ?? undefined} onClick={() => void print()}>
              Print
            </Button>
            <ButtonLink to={backTo} variant="secondary" iconLeft={<ArrowLeft size={16} aria-hidden="true" />}>
              Back
            </ButtonLink>
          </div>
          {printWhy && printable === false && !problem && <p className={styles.small}>{printWhy}</p>}
          {problem && <Alert tone="danger">{problem}</Alert>}
        </div>
      </div>

      <SeatingQueryState loading={active.isLoading} error={active.data ? undefined : active.error} retry={() => void active.refetch()} lines={8}>
        {isRoster
          ? roster.data && (
              <div className={styles.sheets}>
                <RosterSheet roster={roster.data} schoolName={workspace?.school?.name ?? ''} printedBy={session?.user.name ?? ''} printedAt={openedAt} />
              </div>
            )
          : pages.data &&
            (pages.data.pages.length === 0 ? (
              <EmptyState
                icon={Printer}
                title={pages.data.emptyText ?? SEATING_TEXTS.noPlan}
                actions={
                  <ButtonLink to={seatingPath(schoolId, `exam=${examId}${sittingKey ? `&sitting=${sittingKey}` : ''}`)} variant="secondary">
                    Open the seating plan
                  </ButtonLink>
                }
              />
            ) : (
              <div className={styles.sheets} aria-label={SEATING_PRINT_KIND_LABELS[kind]}>
                {pages.data.pages.map((p) => (kind === 'door_notice' ? <DoorNoticeSheet key={`${p.sitting.key}-${p.roomId}`} print={pages.data!} page={p} /> : <RoomListSheet key={`${p.sitting.key}-${p.roomId}`} print={pages.data!} page={p} />))}
              </div>
            ))}
      </SeatingQueryState>
    </>
  );
}
