import { useGetSchoolQuery } from '@/api/endpoints/schools';
import { QueryState } from '@/components/layout/QueryState';
import { ButtonLink, Card, ProgressBar } from '@/components/ui';
import { SchoolStatusBadge } from './SchoolStatusBadge';
import styles from '../schools.module.css';

/**
 * Home of a Principal: the school, how far setup has come and the shortcuts they can use (flow 4).
 * `hideWhenLive`: the Principal Home shows the counts in its stat cards, so the card is only needed during setup.
 */
export function SchoolSummaryCard({ schoolId, hideWhenLive = false }: { schoolId: string; hideWhenLive?: boolean }) {
  const { data, isLoading, error, refetch } = useGetSchoolQuery(schoolId);
  if (hideWhenLive && data && data.status !== 'setting_up') return null;
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={3}>
      {data && (
        <Card
          title={data.name}
          actions={<SchoolStatusBadge status={data.status} />}
        >
          <div className={styles.stack}>
            <div className={styles.statusGrid}>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.students.toLocaleString('en-IN')}</span>
                <span className={styles.small}>Students</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.staff.toLocaleString('en-IN')}</span>
                <span className={styles.small}>Staff</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.divisions.toLocaleString('en-IN')}</span>
                <span className={styles.small}>Divisions</span>
              </div>
            </div>
            {data.status === 'setting_up' && (
              <div className={styles.stack}>
                <span>
                  Setup checklist: {data.readiness.done} of {data.readiness.total} done
                </span>
                <ProgressBar value={data.readiness.done} max={data.readiness.total} label="Setup progress" />
              </div>
            )}
            <div className={styles.inline}>
              <ButtonLink to="/school/setup" size="sm" variant={data.status === 'setting_up' ? 'primary' : 'secondary'}>
                Setup checklist
              </ButtonLink>
              <ButtonLink to="/school/profile" size="sm" variant="secondary">
                School profile
              </ButtonLink>
              <ButtonLink to="/school/leadership" size="sm" variant="secondary">
                Leadership
              </ButtonLink>
              {data.can.settings !== 'none' && (
                <ButtonLink to={`/schools/${data.id}/settings`} size="sm" variant="secondary">
                  Timings
                </ButtonLink>
              )}
            </div>
          </div>
        </Card>
      )}
    </QueryState>
  );
}
