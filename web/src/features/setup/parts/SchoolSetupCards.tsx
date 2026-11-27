import { Plus, School as SchoolIcon } from 'lucide-react';
import type { SchoolSetupCardDto, TrustSetupDto } from '@/api/dto/setup';
import { Badge, ButtonLink, Card, EmptyState, ProgressBar } from '@/components/ui';
import { formatDate } from '@/lib/format';
import { StateBadge } from '../pages/BranchChecklistPage';
import styles from '../setup.module.css';

/** Flow 8, screen 1: the four counts of the Trust, then one card per school with its progress and next step. */
export function TrustCounts({ counts }: { counts: TrustSetupDto['counts'] }) {
  const tiles = [
    { label: 'Schools', value: counts.schools, note: `${counts.live} Live` },
    { label: 'Active staff', value: counts.staff, note: 'across schools' },
    { label: 'Divisions', value: counts.divisions, note: 'this year' },
    { label: 'Governance members', value: counts.members, note: counts.pendingInvites > 0 ? `${counts.pendingInvites} invites pending` : 'no invites pending' },
  ];
  return (
    <div className={styles.statGrid}>
      {tiles.map((t) => (
        <Card key={t.label}>
          <div className={styles.stat}>
            <span className={styles.muted}>{t.label}</span>
            <span className={styles.statNumber}>{t.value}</span>
            <span className={styles.muted}>{t.note}</span>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function SchoolSetupCards({ data }: { data: TrustSetupDto }) {
  if (data.schools.length === 0) {
    return (
      <Card>
        <EmptyState icon={SchoolIcon} title="No school yet." actions={data.can.newSchool ? <ButtonLink to="/schools/new/basics" iconLeft={<Plus size={16} aria-hidden="true" />}>New school</ButtonLink> : undefined}>
          Create your first school to continue.
        </EmptyState>
      </Card>
    );
  }
  return (
    <div className={styles.cards}>
      {data.schools.map((s) => (
        <SchoolCard key={s.id} school={s} />
      ))}
    </div>
  );
}

function SchoolCard({ school: s }: { school: SchoolSetupCardDto }) {
  const checklist = `/schools/${s.id}/setup`;
  return (
    <Card>
      <div className={styles.schoolCard}>
        <div className={styles.schoolHead}>
          <div className={styles.schoolName}>
            <strong>{s.name}</strong>
            <span className={styles.muted}>
              {[s.boards.join(', '), s.city].filter(Boolean).join(' · ')}
            </span>
          </div>
          <span className={styles.badges}>
            <Badge tone={s.status === 'live' ? 'success' : 'neutral'}>{s.status === 'live' ? 'Live' : s.status === 'suspended' ? 'Suspended' : 'Setting up'}</Badge>
            {s.state !== 'setting_up' && <StateBadge state={s.state} />}
          </span>
        </div>
        <div className={styles.progress}>
          <div className={styles.progressRow}>
            <span>
              {s.done} of {s.total} steps done
            </span>
            <span className={styles.muted}>{s.percent}%</span>
          </div>
          <ProgressBar value={s.done} max={s.total} label={`${s.name} setup progress`} tone={s.done === s.total ? 'success' : 'accent'} />
        </div>
        {s.state === 'attention' && s.attentionStep && <span className={styles.muted}>Needs attention: {s.attentionStep} is no longer complete.</span>}
        {s.state === 'ready' && s.readyAt && <span className={styles.muted}>Structure ready on {formatDate(s.readyAt)}.</span>}
        <div className={styles.cardActions}>
          {s.next ? (
            <ButtonLink to={s.next.to} size="sm" aria-label={`Continue: ${s.next.title} for ${s.name}`}>
              Continue: {s.next.title}
            </ButtonLink>
          ) : null}
          <ButtonLink to={checklist} size="sm" variant={s.next ? 'ghost' : 'secondary'} aria-label={`Open checklist of ${s.name}`}>
            Open checklist
          </ButtonLink>
        </div>
      </div>
    </Card>
  );
}
