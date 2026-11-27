import { useState } from 'react';
import type { CellDto, DivisionTimetableDto, ProblemDto } from '@/api/dto/timetable';
import { errorMessage, isApiError } from '@/api/dto/common';
import { useAutoFillMutation, useClearCellMutation, usePlaceCellMutation, usePublishTimetableMutation } from '@/api/endpoints/timetable';
import { Alert, Badge, Button, Checkbox, Drawer, EmptyState, Modal, Select, TextField, useToast } from '@/components/ui';
import { TT_DAY_LABELS, type TtDay, type WeekKey } from '@/domain/timetable';
import { formatDate, formatDateTime } from '@/lib/format';
import styles from '../timetable.module.css';

export interface CellTarget {
  day: TtDay;
  slot: string;
  week: WeekKey;
  existing: CellDto[];
  /** The slot after this one is a teaching slot of the same day, so a double period can be placed. */
  canDouble: boolean;
}

const problemsOf = (e: unknown): ProblemDto[] => {
  if (!isApiError(e)) return [];
  const list = e.data.details?.problems;
  return Array.isArray(list) ? (list as ProblemDto[]) : [];
};

/** Flow 7, screen 12: Put a subject into one period, or change or remove what is there. Hard rule breaks stop it; soft ones ask first. */
export function PlaceModal({ schoolId, data, target, onClose }: { schoolId: string; data: DivisionTimetableDto; target: CellTarget; onClose: () => void }) {
  const toast = useToast();
  const [place, placing] = usePlaceCellMutation();
  const [clear, clearing] = useClearCellMutation();
  const busy = placing.isLoading || clearing.isLoading;
  const first = target.existing[0];
  const needs = data.needs.filter((n) => n.placed < n.periods || (first && n.subjectId === first.subjectId && n.part === first.part));
  const [pick, setPick] = useState(first ? `${first.subjectId}|${first.part}` : (needs[0] ? `${needs[0].subjectId}|${needs[0].part}` : ''));
  const [roomId, setRoomId] = useState(first?.room?.id ?? '');
  const [double, setDouble] = useState(false);
  const [problems, setProblems] = useState<{ hard: ProblemDto[]; soft: ProblemDto[] }>({ hard: [], soft: [] });
  const [error, setError] = useState<string | null>(null);
  const need = data.needs.find((n) => `${n.subjectId}|${n.part}` === pick);
  const label = `${TT_DAY_LABELS[target.day]}, ${target.slot}${target.week === 'both' ? '' : `, Week ${target.week}`}`;

  const run = async (confirm: boolean) => {
    if (!need) return;
    setError(null);
    try {
      await place({
        schoolId,
        yearId: data.year.id,
        divisionId: data.division.id,
        body: { day: target.day, slot: target.slot, week: target.week, subjectId: need.subjectId, part: need.part, roomId: roomId || undefined, double: double || undefined, confirm: confirm || undefined },
      }).unwrap();
      toast(`${need.name} placed on ${label}`);
      onClose();
    } catch (e) {
      const list = problemsOf(e);
      const code = isApiError(e) ? e.data.code : '';
      if (code === 'CONFIRM_WARNINGS') setProblems({ hard: [], soft: list });
      else if (code === 'PLACEMENT_BLOCKED' || code === 'PUBLISH_BLOCKED') setProblems({ hard: list, soft: [] });
      else {
        setProblems({ hard: [], soft: [] });
        setError(errorMessage(e));
      }
    }
  };

  const remove = async () => {
    setError(null);
    try {
      await clear({ schoolId, yearId: data.year.id, divisionId: data.division.id, day: target.day, slot: target.slot, week: target.week }).unwrap();
      toast(`${label} is empty now`);
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const warn = problems.soft.length > 0;

  return (
    <Modal
      open
      onClose={onClose}
      locked={busy}
      size="md"
      title={first ? `Change ${label}` : `Place a subject on ${label}`}
      description={data.division.label}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {first && (
            <Button variant="dangerSoft" onClick={() => void remove()} loading={clearing.isLoading} disabled={placing.isLoading}>
              Remove
            </Button>
          )}
          <Button onClick={() => void run(warn)} loading={placing.isLoading} disabled={!need || clearing.isLoading}>
            {warn ? 'Place anyway' : first ? 'Save' : 'Place'}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {problems.hard.length > 0 && (
          <Alert tone="danger" title="This cannot be placed here">
            <ul className={styles.problemList}>
              {problems.hard.map((p) => (
                <li key={p.message}>{p.message}</li>
              ))}
            </ul>
          </Alert>
        )}
        {warn && (
          <Alert tone="warning" title="Check this first">
            <ul className={styles.problemList}>
              {problems.soft.map((p) => (
                <li key={p.message}>{p.message}</li>
              ))}
            </ul>
          </Alert>
        )}
        {needs.length === 0 ? (
          <Alert tone="info">Every subject of {data.division.label} already has all its periods. Remove one first, or change a placed period.</Alert>
        ) : (
          <>
            <Select
              label="Subject"
              value={pick}
              onChange={(e) => {
                setPick(e.target.value);
                setProblems({ hard: [], soft: [] });
                setRoomId('');
              }}
              options={needs.map((n) => ({
                value: `${n.subjectId}|${n.part}`,
                label: `${n.part === 'whole' ? '' : n.part === 'theory' ? 'Theory of ' : 'Practical of '}${n.name} · ${n.placed} of ${n.periods} placed${n.staff ? ` · ${n.staff.name}` : ''}${n.electiveGroupId ? ' · elective' : ''}`,
              }))}
              error={need && !need.staff ? 'No teacher yet. Allocate one in Teacher allocation.' : undefined}
            />
            {need?.electiveGroupId && <Alert tone="info">This subject is an elective. All the electives of the group are placed in this period together, each with its own teacher.</Alert>}
            {need && need.rooms.length > 0 && (
              <Select
                label="Room"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                options={[{ value: '', label: 'Choose a free room for me' }, ...need.rooms.map((r) => ({ value: r.id, label: r.name }))]}
                helper="This subject needs a special room."
              />
            )}
            {!first && target.canDouble && <Checkbox label="Double period (this and the next period)" checked={double} onChange={(e) => setDouble(e.target.checked)} />}
          </>
        )}
      </div>
    </Modal>
  );
}

/** Flow 7, screen 13: Fill the empty periods of a division with the allocated teachers, never touching what is placed. */
export function AutoFillModal({ schoolId, data, onClose }: { schoolId: string; data: DivisionTimetableDto; onClose: () => void }) {
  const [fill, { isLoading }] = useAutoFillMutation();
  const [result, setResult] = useState<{ placed: number; missed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const left = data.missingPeriods;

  const run = async () => {
    setError(null);
    try {
      setResult(await fill({ schoolId, yearId: data.year.id, divisionId: data.division.id }).unwrap());
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Auto-fill ${data.division.label}`}
      description="Empty periods are filled with the subjects still to place. A period already placed is never moved. No rule is broken: a teacher is not put in two classes, a room is not double booked and the limits of the school are kept."
      footer={
        <div className={styles.footerButtons}>
          <Button variant={result ? 'primary' : 'secondary'} onClick={onClose} disabled={isLoading}>
            {result ? 'Done' : 'Cancel'}
          </Button>
          {!result && (
            <Button onClick={() => void run()} loading={isLoading}>
              Fill {left} {left === 1 ? 'period' : 'periods'}
            </Button>
          )}
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {result ? (
          <Alert tone={result.missed === 0 ? 'success' : 'warning'} title={`${result.placed} ${result.placed === 1 ? 'period' : 'periods'} placed`}>
            {result.missed === 0 ? 'Every period is placed. Check the grid, then publish.' : `${result.missed} could not be placed without breaking a rule. Place them by hand, or free a teacher or a room.`}
          </Alert>
        ) : (
          <p className={styles.muted}>
            {left} {left === 1 ? 'period is' : 'periods are'} still to place.
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Flow 7, screen 14: Publish the draft as the next version from a date. The old version keeps running until that day. */
export function PublishModal({ schoolId, data, onClose }: { schoolId: string; data: DivisionTimetableDto; onClose: () => void }) {
  const toast = useToast();
  const [publish, { isLoading }] = usePublishTimetableMutation();
  const [from, setFrom] = useState(data.publishFrom.suggested);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [problems, setProblems] = useState<ProblemDto[]>([]);
  const [lateMissing, setLateMissing] = useState(0);
  const missing = Math.max(data.missingPeriods, lateMissing);
  const inForce = data.versions.find((v) => v.inForce || (v.status === 'published' && v.version !== null));
  const next = (data.versions.filter((v) => v.version !== null).length > 0 ? Math.max(...data.versions.map((v) => v.version ?? 0)) : 0) + 1;

  const run = async () => {
    setError(null);
    setFieldError(null);
    setProblems([]);
    try {
      await publish({ schoolId, yearId: data.year.id, divisionId: data.division.id, body: { effectiveFrom: from, ...(missing > 0 ? { anyway: true } : {}) } }).unwrap();
      toast(missing > 0 ? `${data.division.label} timetable published from ${formatDate(from)}, with ${missing} ${missing === 1 ? 'period' : 'periods'} still to place` : `${data.division.label} timetable published from ${formatDate(from)}`);
      onClose();
    } catch (e) {
      if (isApiError(e) && e.data.fields?.effectiveFrom) setFieldError(e.data.fields.effectiveFrom);
      else if (isApiError(e) && e.data.code === 'PUBLISH_BLOCKED') setProblems(problemsOf(e));
      else if (isApiError(e) && e.data.code === 'CONFIRM_INCOMPLETE') setLateMissing(Number(e.data.details?.missing) || 1);
      else setError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      locked={isLoading}
      title={`Publish ${data.division.label} timetable`}
      description={`This becomes version ${next}. Teachers and students see it from the date you choose. The teachers are taken from Teacher allocation on that date.`}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button onClick={() => void run()} loading={isLoading}>
            {missing > 0 ? `Publish version ${next} anyway` : `Publish version ${next}`}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {problems.length > 0 && (
          <Alert tone="danger" title="Fix these first">
            <ul className={styles.problemList}>
              {problems.map((p) => (
                <li key={p.message}>{p.message}</li>
              ))}
            </ul>
          </Alert>
        )}
        {missing > 0 && (
          <Alert tone="warning" title={`${missing} ${missing === 1 ? 'period is' : 'periods are'} not placed`}>
            Teachers and students will see a week with {missing === 1 ? 'a free period' : 'free periods'} where {missing === 1 ? 'a subject is' : 'subjects are'} still to be placed. Publish anyway if the school needs this timetable now, and finish it in a new version. The version is marked with the number of periods left.
          </Alert>
        )}
        {inForce && inForce.effectiveFrom && <Alert tone="info">Version {inForce.version} stays in force until the day before. It is kept in the history.</Alert>}
        <TextField label="Starts on" type="date" required value={from} min={data.publishFrom.min} max={data.publishFrom.max} onChange={(e) => setFrom(e.target.value)} error={fieldError ?? undefined} />
      </div>
    </Modal>
  );
}

/** The versions of a division: the draft and every published version, newest first. */
export function VersionsDrawer({ data, onClose }: { data: DivisionTimetableDto; onClose: () => void }) {
  return (
    <Drawer open onClose={onClose} title={`Versions of ${data.division.label}`} subtitle="Each publish makes a new version. Older ones are kept.">
      {data.versions.length === 0 ? (
        <EmptyState title="Nothing yet.">Place periods and publish to make version 1.</EmptyState>
      ) : (
        <div>
          {data.versions.map((v) => (
            <div key={v.id} className={styles.versionRow}>
              <span className={styles.statusRow}>
                <strong>{v.status === 'draft' ? 'Draft' : `Version ${v.version}`}</strong>
                {v.inForce && <Badge tone="success">In force</Badge>}
                {v.status === 'draft' && <Badge tone="warning">Not published</Badge>}
              </span>
              {v.effectiveFrom && <span>From {formatDate(v.effectiveFrom)}</span>}
              {v.unplaced > 0 && <span className={styles.small}>Published with {v.unplaced} {v.unplaced === 1 ? 'period' : 'periods'} not placed</span>}
              {v.publishedBy && v.publishedAt && (
                <span className={styles.small}>
                  Published by {v.publishedBy}, {formatDateTime(v.publishedAt)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
