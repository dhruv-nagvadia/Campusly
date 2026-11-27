import { ArrowRightLeft, ChevronDown, ChevronUp, Lock, LockOpen, Pin, PinOff } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { DivisionCardDto, RosterStudentDto } from '@/api/dto/placement';
import { Badge, Button, IconButton } from '@/components/ui';
import { STUDENT_STATUS_LABELS } from '@/domain/students';
import { formatDate } from '@/lib/format';
import styles from '../placement.module.css';

interface DivisionCardProps {
  schoolId: string;
  division: DivisionCardDto;
  canEdit: boolean;
  busy: boolean;
  onMove: (student: RosterStudentDto) => void;
  onPin: (student: RosterStudentDto) => void;
  onLock: () => void;
  onUnlock: () => void;
}

/** One division of a class: strength, gender split, class teacher, lock state and the list with roll numbers. */
export function DivisionCard({ schoolId, division: d, canEdit, busy, onMove, onPin, onLock, onUnlock }: DivisionCardProps) {
  const [open, setOpen] = useState(true);
  const full = d.seatsLeft === 0;
  return (
    <section className={`${styles.divCard} ${full ? styles.divFull : ''}`} aria-label={`Division ${d.label}`}>
      <div className={styles.divHead}>
        <div className={styles.tight}>
          <h3 className={styles.divTitle}>{d.label}</h3>
          {d.stream && <span className={styles.small}>{d.stream}</span>}
        </div>
        <span className={styles.badges}>
          {d.locked && (
            <Badge tone="success">
              <Lock size={12} aria-hidden="true" /> Roll nos. locked
            </Badge>
          )}
          {full && <Badge tone="warning">Full</Badge>}
          {d.confirmedBy && <Badge tone="info">Confirmed</Badge>}
          {d.problem && <Badge tone="danger">Problem reported</Badge>}
        </span>
      </div>

      <dl className={styles.facts}>
        <Fact label="Strength" value={`${d.strength} of ${d.capacity}`} />
        <Fact label="Seats left" value={String(d.seatsLeft)} />
        <Fact label="Boys, girls" value={`${d.boys}, ${d.girls}${d.other > 0 ? `, ${d.other} other` : ''}`} />
        <Fact label="Class teacher" value={d.classTeacher ?? 'Not given yet'} />
      </dl>

      {d.locked && d.lockedBy && <p className={styles.small}>Locked by {d.lockedBy}{d.lockedAt ? ` on ${formatDate(d.lockedAt)}` : ''}.</p>}
      {!d.locked && d.unlockReason && <p className={styles.small}>Unlocked: {d.unlockReason}</p>}
      {d.confirmedBy && <p className={styles.small}>Confirmed by {d.confirmedBy}{d.confirmedAt ? ` on ${formatDate(d.confirmedAt)}` : ''}.</p>}
      {d.problem && (
        <div className={styles.noteBox}>
          <strong>{d.problem.by} reported a problem:</strong> {d.problem.note}
        </div>
      )}

      <div className={styles.divActions}>
        {d.locked ? (
          <Button variant="secondary" size="sm" iconLeft={<LockOpen size={16} aria-hidden="true" />} onClick={onUnlock} disabled={!canEdit || busy}>
            Unlock
          </Button>
        ) : (
          <Button variant="secondary" size="sm" iconLeft={<Lock size={16} aria-hidden="true" />} onClick={onLock} disabled={!canEdit || busy || !!d.lockReason} loading={busy}>
            Lock
          </Button>
        )}
        <Button variant="ghost" size="sm" iconLeft={open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'Hide students' : `Show students (${d.students.length})`}
        </Button>
      </div>
      {!d.locked && d.lockReason && <p className={styles.small}>{d.lockReason}</p>}

      {open &&
        (d.students.length === 0 ? (
          <p className={styles.muted}>No students in this division yet.</p>
        ) : (
          <ul className={styles.students}>
            {d.students.map((s) => (
              <li key={s.enrolmentId} className={styles.studentRow}>
                <span className={styles.roll} aria-label="Roll number">
                  {s.roll ?? '-'}
                </span>
                <span className={styles.studentName}>
                  <Link to={`/schools/${schoolId}/students/${s.studentId}`}>{s.name}</Link>
                  <span className={styles.small}>
                    {s.admissionNo}
                    {s.status !== 'active' ? ` · ${STUDENT_STATUS_LABELS[s.status]}` : ''}
                  </span>
                </span>
                <span className={styles.rowActions}>
                  <IconButton
                    label={s.pinned ? `Unpin ${s.name}` : `Pin ${s.name} to ${d.label}`}
                    icon={s.pinned ? <PinOff size={18} /> : <Pin size={18} />}
                    onClick={() => onPin(s)}
                    disabled={!canEdit || busy}
                  />
                  <IconButton label={`Move ${s.name}`} icon={<ArrowRightLeft size={18} />} onClick={() => onMove(s)} disabled={!canEdit || busy || (s.status !== 'active' && s.status !== 'detained')} />
                </span>
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className={styles.fact}>
      <dt className={styles.factLabel}>{label}</dt>
      <dd className={styles.factValue}>
        {value}
      </dd>
    </div>
  );
}
