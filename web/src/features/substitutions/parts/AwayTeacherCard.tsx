import type { AwayTeacherDto, PeriodDto, SubCan } from '@/api/dto/substitutions';
import { Alert, Badge, Button, Card, type BadgeTone } from '@/components/ui';
import type { AwaySource } from '@/domain/substitution';
import styles from '../board.module.css';

/** Flow 13e, screen E1: one away teacher with the periods that need cover. */

const SOURCE_TONE: Record<AwaySource, BadgeTone> = {
  'Approved leave': 'info',
  'Pending leave': 'warning',
  'Marked absent': 'danger',
  'Not punched': 'warning',
  'On duty': 'info',
};

const periodName = (p: PeriodDto): string => `${p.divisionLabel}${p.subject ? ` ${p.subject}` : ''}, ${p.slotText}`;

function statusOf(p: PeriodDto): { tone: BadgeTone; text: string } {
  if (p.state === 'Open') return { tone: 'danger', text: 'Needs cover' };
  if (p.state === 'Needs attention') return { tone: 'warning', text: `Needs attention${p.attention ? `: ${p.attention}` : ''}` };
  if (p.cover === 'Teacher') return { tone: 'success', text: `Assigned to ${p.coverText ?? p.substituteName ?? 'a teacher'}` };
  return { tone: 'success', text: `Fallback: ${p.coverText ?? p.cover ?? 'covered'}` };
}

interface Props {
  teacher: AwayTeacherDto;
  can: SubCan;
  /** The month of this day is closed: nothing can change. */
  locked: boolean;
  onAssign: (p: PeriodDto) => void;
  onFallback: (p: PeriodDto) => void;
  onRemove: (p: PeriodDto) => void;
  onRelease: (t: AwayTeacherDto) => void;
}

export function AwayTeacherCard({ teacher, can, locked, onAssign, onFallback, onRemove, onRelease }: Props) {
  return (
    <Card padded={false} aria-label={`${teacher.name}, ${teacher.sourceText}`}>
      <div className={styles.teacherHead}>
        <h2 className={styles.teacherName}>{teacher.name}</h2>
        <span className={styles.small}>{`${teacher.code} · ${teacher.designation}`}</span>
        <ul className={styles.chips} aria-label="Why this teacher is away">
          <li>
            <Badge tone={SOURCE_TONE[teacher.source]}>{teacher.sourceText}</Badge>
          </li>
        </ul>
        {teacher.source === 'Pending leave' && <p className={styles.small}>Leave not approved yet.</p>}
        {teacher.leaveUntilText && <p className={styles.small}>{teacher.leaveUntilText}</p>}
        {teacher.longLeave && <p className={styles.small}>This is a long leave. Consider handing the seats over in Teacher allocation.</p>}
      </div>

      {teacher.note && (
        <div className={styles.teacherNote}>
          <Alert
            tone="warning"
            action={
              can.manage && teacher.canRelease ? (
                <Button size="sm" variant="secondary" disabled={locked} onClick={() => onRelease(teacher)}>
                  Release all proxies
                  <span className="sr-only">{` for ${teacher.name}`}</span>
                </Button>
              ) : undefined
            }
          >
            {teacher.note}
          </Alert>
          {locked && can.manage && teacher.canRelease && <p className={styles.small}>This month is closed, so the proxies cannot be released.</p>}
        </div>
      )}

      <ul className={styles.periods} aria-label={`Periods of ${teacher.name}`}>
        {teacher.periods.map((p) => (
          <PeriodRow key={p.key} p={p} can={can} locked={locked} onAssign={onAssign} onFallback={onFallback} onRemove={onRemove} />
        ))}
      </ul>
    </Card>
  );
}

interface RowProps {
  p: PeriodDto;
  can: SubCan;
  locked: boolean;
  onAssign: (p: PeriodDto) => void;
  onFallback: (p: PeriodDto) => void;
  onRemove: (p: PeriodDto) => void;
}

function PeriodRow({ p, can, locked, onAssign, onFallback, onRemove }: RowProps) {
  const status = statusOf(p);
  const covered = p.state !== 'Open';
  const off = locked || !p.canAct;
  const why = !p.canAct ? 'This class is outside your scope.' : locked ? 'This month is closed.' : null;
  const name = periodName(p);
  const holder = p.state === 'Needs attention' && p.coverText ? `Now: ${p.coverText}` : null;

  return (
    <li className={styles.period}>
      <div className={styles.periodMain}>
        <span className={styles.periodTitle}>{`${p.slotText} · ${p.timeText}`}</span>
        <span>{`${p.divisionLabel}${p.subject ? ` · ${p.subject}` : ''}`}</span>
        {p.block && <span className={styles.small}>Elective: this teacher&apos;s subject only</span>}
        {p.wholeDay && p.state === 'Open' && can.manage && <span className={styles.small}>Whole day: Auto-assign never picks for this. Assign a teacher yourself.</span>}
      </div>

      <div className={styles.periodStatus}>
        <ul className={styles.chips} aria-label={`Cover status of ${name}`}>
          <li>
            <Badge tone={status.tone}>{status.text}</Badge>
          </li>
          {p.openSoon && (
            <li>
              <Badge tone="warning">Starts soon</Badge>
            </li>
          )}
          {p.substitutionId && p.notified && (
            <li>
              <Badge tone="neutral">Notified</Badge>
            </li>
          )}
          {p.late && (
            <li>
              <Badge tone="neutral">Assigned after the period started</Badge>
            </li>
          )}
        </ul>
        {holder && <span className={styles.small}>{holder}</span>}
        {p.overrideReason && <span className={styles.small}>{`Limit passed: ${p.overrideReason}`}</span>}
        {p.byName && covered && <span className={styles.small}>{p.byName.startsWith('by ') ? p.byName : `by ${p.byName}`}</span>}
      </div>

      {can.manage && (
        <div className={styles.periodActions}>
          {covered ? (
            <>
              <Button size="sm" variant="secondary" disabled={off} onClick={() => onAssign(p)}>
                Change
                <span className="sr-only">{` the substitute for ${name}`}</span>
              </Button>
              {p.substitutionId && (
                <Button size="sm" variant="dangerSoft" disabled={off} onClick={() => onRemove(p)}>
                  Remove
                  <span className="sr-only">{` the proxy for ${name}`}</span>
                </Button>
              )}
            </>
          ) : (
            <Button size="sm" disabled={off} onClick={() => onAssign(p)}>
              Assign
              <span className="sr-only">{` a substitute for ${name}`}</span>
            </Button>
          )}
          <Button size="sm" variant="secondary" disabled={off} onClick={() => onFallback(p)}>
            Choose another way
            <span className="sr-only">{` to cover ${name}`}</span>
          </Button>
          {why && <p className={styles.reason}>{why}</p>}
        </div>
      )}
    </li>
  );
}
