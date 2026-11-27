import { AlertTriangle, ArrowDown, ArrowUp, Lock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { PlanChapterDto, PlanRequestDto, PlanWarningDto } from '@/api/dto/syllabus';
import { Badge, Button, IconButton, TextField, type BadgeTone } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { planDay, planRange, type DraftRow, type RowErrors } from './planDraft';
import styles from './planDates.module.css';

const STATUS: Record<PlanChapterDto['status'], { label: string; tone: BadgeTone }> = {
  no_date: { label: 'No date', tone: 'neutral' },
  planned: { label: 'Planned', tone: 'info' },
  in_progress: { label: 'In progress', tone: 'warning' },
  done: { label: 'Done', tone: 'success' },
};

interface Props {
  schoolId: string;
  chapter: PlanChapterDto;
  row: DraftRow;
  index: number;
  count: number;
  yearStart: string;
  yearEnd: string;
  errors: RowErrors | undefined;
  warnings: PlanWarningDto[];
  /** Open request of this chapter, if any. */
  request: PlanRequestDto | undefined;
  canEdit: boolean;
  canReorder: boolean;
  canExclude: boolean;
  canRequest: boolean;
  /** True when this chapter's dates are locked for the person (a teacher on a locked term). */
  lockedForMe: boolean;
  onChange: (patch: Partial<DraftRow>) => void;
  onMove: (direction: -1 | 1) => void;
  onExclude: () => void;
  onInclude: () => void;
  onRequest: () => void;
  onWithdraw: (request: PlanRequestDto) => void;
}

/** One chapter of the plan: order buttons, name, periods, the two dates, status, warnings and the row actions. */
export function PlanChapterRow({ schoolId, chapter, row, index, count, yearStart, yearEnd, errors, warnings, request, canEdit, canReorder, canExclude, canRequest, lockedForMe, onChange, onMove, onExclude, onInclude, onRequest, onWithdraw }: Props) {
  const [showHistory, setShowHistory] = useState(false);
  const name = `${chapter.number}. ${chapter.name}`;
  const datesOff = !canEdit || lockedForMe || row.excluded;
  const status = STATUS[chapter.status];
  const periods = chapter.periods === null ? 'No periods set' : `${chapter.periods} ${chapter.periods === 1 ? 'period' : 'periods'}`;

  return (
    <li className={cn(styles.chapter, row.excluded && styles.excluded)}>
      <div className={styles.cOrder}>
        {canReorder && (
          <>
            <IconButton size="sm" variant="secondary" label={`Move ${name} up`} icon={<ArrowUp size={16} />} disabled={index === 0} onClick={() => onMove(-1)} />
            <IconButton size="sm" variant="secondary" label={`Move ${name} down`} icon={<ArrowDown size={16} />} disabled={index === count - 1} onClick={() => onMove(1)} />
          </>
        )}
      </div>

      <div className={styles.cName}>
        <strong className={styles.chapterName}>{name}</strong>
        <span className={styles.muted}>{chapter.unitName}</span>
      </div>

      <div className={styles.cPeriods}>
        <span className={styles.miniLabel} aria-hidden="true">
          Periods
        </span>
        <span>{periods}</span>
      </div>

      <div className={styles.cStart}>
        <span className={styles.miniLabel} aria-hidden="true">
          Start
        </span>
        <TextField
          type="date"
          hideLabel
          label={`Start date, ${name}`}
          value={row.start}
          min={yearStart}
          max={yearEnd}
          disabled={datesOff}
          error={errors?.start}
          onChange={(e) => onChange({ start: e.target.value })}
        />
      </div>

      <div className={styles.cEnd}>
        <span className={styles.miniLabel} aria-hidden="true">
          End
        </span>
        <TextField
          type="date"
          hideLabel
          label={`End date, ${name}`}
          value={row.end}
          min={row.start || yearStart}
          max={yearEnd}
          disabled={datesOff}
          error={errors?.end}
          onChange={(e) => onChange({ end: e.target.value })}
        />
      </div>

      <div className={styles.cStatus}>
        {row.excluded ? <Badge tone="neutral">Not for this division</Badge> : <Badge tone={status.tone}>{chapter.status === 'done' && chapter.completedOn ? `Done ${planDay(chapter.completedOn)}` : status.label}</Badge>}
        {chapter.locked && (
          <Badge tone="accent">
            <Lock size={12} aria-hidden="true" /> Locked
          </Badge>
        )}
      </div>

      <div className={styles.cNotes}>
        {row.excluded && <p className={styles.small}>Not for this division: {row.excludeReason || chapter.excludeReason || 'no reason given'}</p>}
        {lockedForMe && !row.excluded && <p className={styles.small}>Locked. Send a request to change it.</p>}
        {request && (
          <p className={styles.small}>
            Change requested: {planRange(request.newStart, request.newEnd)}.{' '}
            <Link className={styles.link} to={`/schools/${schoolId}/syllabus/requests`}>
              {request.number}
            </Link>
          </p>
        )}
        {warnings.map((w) => (
          <p key={w.key} className={styles.warningLine}>
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{w.message}</span>
            {w.suggestedDate && w.field && canEdit && !lockedForMe && (
              <Button size="sm" variant="secondary" onClick={() => onChange(w.field === 'start' ? { start: w.suggestedDate ?? '' } : { end: w.suggestedDate ?? '' })}>
                Move to {planDay(w.suggestedDate)}
              </Button>
            )}
          </p>
        ))}
      </div>

      <div className={styles.cActions}>
        {canRequest && chapter.locked && !request && !row.excluded && (
          <Button size="sm" variant="secondary" onClick={onRequest}>
            Request change
            <span className="sr-only"> for {name}</span>
          </Button>
        )}
        {request?.can.withdraw && (
          <Button size="sm" variant="ghost" onClick={() => onWithdraw(request)}>
            Withdraw request
            <span className="sr-only"> for {name}</span>
          </Button>
        )}
        {canExclude &&
          (row.excluded ? (
            <Button size="sm" variant="ghost" onClick={onInclude}>
              Include again
              <span className="sr-only"> {name}</span>
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={onExclude}>
              Not for this division
              <span className="sr-only">: {name}</span>
            </Button>
          ))}
        {chapter.history.length > 0 && (
          <Button size="sm" variant="ghost" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)}>
            History
            <span className="sr-only"> of {name}</span>
          </Button>
        )}
      </div>

      {showHistory && (
        <ul className={styles.cHistory} aria-label={`History of ${name}`}>
          {chapter.history.map((h) => (
            <li key={`${h.at}-${h.by}`} className={styles.small}>
              {h.by}, {formatDateTime(h.at)}. {planRange(h.newStart, h.newEnd)}, was {planRange(h.oldStart, h.oldEnd)}.
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
