import { CalendarClock, Download, Grid3x3, Printer, Send, Wand2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DutyDto, DutyRoomDto, DutyRosterDto, DutySittingDto } from '@/api/dto/examSeating';
import { useExportDutiesMutation, useGetDutyRosterQuery } from '@/api/endpoints/examSeating';
import { Alert, Button, ButtonLink, EmptyState, PageHeader, Tabs, useToast } from '@/components/ui';
import { SEATING_TEXTS } from '@/domain/examSeating';
import { downloadText } from '@/features/staff/importFile';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { useDocumentTitle } from '@/lib/hooks';
import { examsPath } from '../../examsUi';
import { dayText } from '../../sheet/sheetUi';
import { AssignDutyDialog, type DutyTarget } from '../parts/AssignDutyDialog';
import { DutyCounts } from '../parts/DutyCounts';
import { DutySittingCard } from '../parts/DutySittingCard';
import { ExamGate } from '../parts/ExamGate';
import { GenerateDutiesDialog } from '../parts/GenerateDutiesDialog';
import { PublishDutiesDialog } from '../parts/PublishDutiesDialog';
import { RemoveDutyDialog } from '../parts/RemoveDutyDialog';
import { refused, SeatingQueryState } from '../parts/SeatingQueryState';
import { seatingPath, seatingPrintPath } from '../seatingUi';
import styles from '../duties.module.css';

const BOM = '﻿';
const ALL_DATES = 'all';

/**
 * Flow 15a-3, screen a16 (route `/schools/:schoolId/exams/duties`): the invigilation roster by date, Unfilled in red, hand assignment, the count per
 * teacher, the conflicts, Publish. The address keeps the choices: `?exam=&date=&dialog=generate|assign|add|publish&duty=&sitting=&room=`.
 */
export function DutyRosterPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Invigilation duties');
  return (
    <div className={styles.page}>
      <ExamGate schoolId={schoolId} title="Invigilation duties" subtitle="Who invigilates which room, for each sitting of an exam.">
        {({ examId, picker, params, setParam }) => <RosterLoader schoolId={schoolId} examId={examId} picker={picker} params={params} setParam={setParam} />}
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

function RosterLoader({ schoolId, examId, picker, params, setParam }: ViewProps) {
  const date = params.get('date');
  const { data, isLoading, error, refetch } = useGetDutyRosterQuery({ schoolId, examId, ...(date && date !== ALL_DATES ? { date } : {}) });
  return (
    <>
      {(!data || refused(error)) && <PageHeader title="Invigilation duties" subtitle="Who invigilates which room, for each sitting of an exam." breadcrumb={[{ label: 'Exams', to: examsPath(schoolId) }, { label: 'Invigilation duties' }]} />}
      <SeatingQueryState loading={isLoading} error={data ? undefined : error} retry={() => void refetch()} lines={10}>
        {data && <Roster schoolId={schoolId} examId={examId} roster={data} picker={picker} params={params} setParam={setParam} />}
      </SeatingQueryState>
    </>
  );
}

function Tile({ value, label, tone }: { value: number; label: string; tone?: 'danger' }) {
  return (
    <li className={styles.tile}>
      <span className={tone === 'danger' && value > 0 ? `${styles.tileValue} ${styles.tileDanger}` : styles.tileValue}>{value}</span>
      <span className={styles.small}>{label}</span>
    </li>
  );
}

function Roster({ schoolId, examId, roster, picker, params, setParam }: ViewProps & { roster: DutyRosterDto }) {
  const toast = useToast();
  const [exportDuties, exporting] = useExportDutiesMutation();
  const [problem, setProblem] = useState<string | null>(null);
  const [removing, setRemoving] = useState<DutyDto | null>(null);
  const { can, totals } = roster;
  const dateParam = params.get('date');
  const date = dateParam && roster.dates.some((d) => d.date === dateParam) ? dateParam : ALL_DATES;
  const dialog = params.get('dialog');
  const dutyId = params.get('duty');
  const sittingKey = params.get('sitting');
  const roomParam = params.get('room');

  const allDuties = roster.sittings.flatMap((s) => [...s.rooms.flatMap((r) => r.duties.map((d) => ({ d, s }))), ...s.reserves.map((d) => ({ d, s }))]);
  const assignTarget: DutyTarget | null = (() => {
    if (dialog === 'assign' && dutyId) {
      const hit = allDuties.find((x) => x.d.id === dutyId);
      return hit ? { kind: 'assign', duty: hit.d, sitting: hit.s } : null;
    }
    if (dialog === 'add' && sittingKey) {
      const s = roster.sittings.find((x) => x.key === sittingKey);
      if (!s) return null;
      const room = roomParam ? s.rooms.find((r) => r.roomId === roomParam) : null;
      if (roomParam && !room) return null;
      return { kind: 'add', sitting: s, roomId: room?.roomId ?? null, roomName: room?.roomName ?? null };
    }
    return null;
  })();
  const closeDialog = () => setParam({ dialog: null, duty: null, sitting: null, room: null });
  const onAssign = (d: DutyDto) => setParam({ dialog: 'assign', duty: d.id, sitting: null, room: null }, false);
  const onAdd = (s: DutySittingDto, r: DutyRoomDto | null) => setParam({ dialog: 'add', sitting: s.key, room: r?.roomId ?? null, duty: null }, false);

  const exportCsv = async () => {
    setProblem(null);
    try {
      const res = await exportDuties({ schoolId, examId, body: date === ALL_DATES ? {} : { date } }).unwrap();
      if (res.csv !== null) downloadText(res.fileName, BOM + res.csv);
      toast(res.message);
    } catch (e) {
      setProblem(errorMessage(e));
    }
  };

  const makeWhy = can.generate ? null : (roster.readOnlyReason ?? 'You cannot make duties.');
  const publishWhy = can.publish ? roster.publishReason : (roster.readOnlyReason ?? 'You cannot publish duties.');
  const rosterLink = seatingPrintPath(schoolId, `exam=${examId}&kind=roster${date === ALL_DATES ? '' : `&date=${date}`}`);

  return (
    <>
      <PageHeader
        title="Invigilation duties"
        subtitle={`${roster.exam.name}, ${roster.exam.termName}. ${roster.exam.yearName}.`}
        breadcrumb={[{ label: 'Exams', to: examsPath(schoolId, `year=${roster.exam.yearId}`) }, { label: 'Invigilation duties' }]}
        actions={
          <div className={styles.headActions}>
            {can.seating && (
              <ButtonLink to={seatingPath(schoolId, `exam=${examId}`)} variant="secondary" iconLeft={<Grid3x3 size={16} aria-hidden="true" />}>
                Seating plan
              </ButtonLink>
            )}
            {can.print ? (
              <ButtonLink to={rosterLink} variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />}>
                Roster
              </ButtonLink>
            ) : (
              <Button variant="secondary" iconLeft={<Printer size={16} aria-hidden="true" />} disabled title="Only the exam cell and the office can print the roster.">
                Roster
              </Button>
            )}
            <Button variant="secondary" iconLeft={<Download size={16} aria-hidden="true" />} loading={exporting.isLoading} disabled={!can.export} title={can.export ? undefined : 'You cannot export the roster.'} onClick={() => void exportCsv()}>
              Export CSV
            </Button>
            <Button variant="secondary" iconLeft={<Wand2 size={16} aria-hidden="true" />} disabled={!can.generate} title={makeWhy ?? undefined} onClick={() => setParam({ dialog: 'generate' }, false)}>
              Make duties
            </Button>
            <Button iconLeft={<Send size={16} aria-hidden="true" />} disabled={!can.publish || !!roster.publishReason} title={publishWhy ?? undefined} onClick={() => setParam({ dialog: 'publish' }, false)}>
              Publish
            </Button>
          </div>
        }
      />
      {picker}
      {roster.readOnlyReason && <Alert tone="info">{roster.readOnlyReason}</Alert>}
      {can.publish && roster.publishReason && roster.sittings.length > 0 && <p className={styles.small}>{roster.publishReason}</p>}
      {problem && <Alert tone="danger">{problem}</Alert>}

      {roster.sittings.length === 0 && roster.dates.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={roster.noSittingsText ?? SEATING_TEXTS.noSittings}
          actions={
            <ButtonLink to={examsPath(schoolId, `year=${roster.exam.yearId}`)} variant="secondary">
              Open exams
            </ButtonLink>
          }
        />
      ) : (
        <>
          <ul className={styles.tiles} aria-label="Duty counts">
            <Tile value={totals.needed} label="Duties needed" />
            <Tile value={totals.assigned} label="Assigned" />
            <Tile value={totals.unfilled} label="Unfilled" tone="danger" />
            <Tile value={totals.unpublished} label="Not published" />
          </ul>
          <Tabs
            label="Dates"
            items={[{ id: ALL_DATES, label: 'All dates' }, ...roster.dates.map((d) => ({ id: d.date, label: dayText(d.date), ...(d.unfilled > 0 ? { count: d.unfilled } : {}) }))]}
            value={date}
            onChange={(id) => setParam({ date: id === ALL_DATES ? null : id })}
          />
          {roster.dates.some((d) => d.unfilled > 0) && <p className={styles.small}>The number on a date is the duties that are still unfilled.</p>}
          <div className={styles.layout}>
            <div className={styles.stack}>
              {roster.sittings.length === 0 ? (
                <EmptyState icon={CalendarClock} title="No sitting on this date." />
              ) : (
                roster.sittings.map((s) => <DutySittingCard key={s.key} sitting={s} roster={roster} onAssign={onAssign} onRemove={setRemoving} onAdd={onAdd} />)
              )}
            </div>
            <DutyCounts roster={roster} />
          </div>
        </>
      )}

      <GenerateDutiesDialog schoolId={schoolId} examId={examId} roster={roster} open={dialog === 'generate'} onClose={closeDialog} />
      <AssignDutyDialog schoolId={schoolId} examId={examId} roster={roster} target={assignTarget} onClose={closeDialog} />
      <PublishDutiesDialog schoolId={schoolId} examId={examId} roster={roster} open={dialog === 'publish'} date={date === ALL_DATES ? null : date} onClose={closeDialog} />
      <RemoveDutyDialog schoolId={schoolId} examId={examId} duty={removing} onClose={() => setRemoving(null)} />
    </>
  );
}
