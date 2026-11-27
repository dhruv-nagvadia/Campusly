import { Inbox, School } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useGetTrustHomeQuery } from '@/api/endpoints/trust';
import { useAppSelector } from '@/app/hooks';
import { Badge, ButtonLink, Card, EmptyState, KeyValueList, PageHeader, ProgressBar } from '@/components/ui';
import { FeeHomeCards } from '@/features/fees/parts/FeeHomeCards';
import { selectSession } from '@/features/session/sessionSlice';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { TrialBadge } from '../parts/TrialBadge';
import { useTrust } from '../useTrust';
import styles from '../trust.module.css';

const SCHOOL_STATUS = {
  setting_up: { label: 'Setting up', tone: 'warning' },
  live: { label: 'Live', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'danger' },
  archived: { label: 'Archived', tone: 'neutral' },
} as const;

/** Flow 3, screen 12: Home of a Trust workspace. What it shows depends on the access level. */
export function TrustHomePage() {
  useDocumentTitle('Home');
  const session = useAppSelector(selectSession);
  const { trustName, level, caps } = useTrust();
  const { data, isLoading, error, refetch } = useGetTrustHomeQuery();
  const first = session?.user.name.split(' ')[0] ?? '';
  const settingUp = caps.editSetup && data && data.checklist.done < data.checklist.total;

  return (
    <div className={styles.page}>
      <PageHeader title={`Welcome, ${first}`} subtitle={`${trustName} · Trustee · ${level}`} actions={data && <TrialBadge trial={data.trial} />} />
      <ReadOnlyBanner />
      <FeeHomeCards />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <>
            {settingUp && (
              <Card
                title="Finish setting up"
                actions={
                  <ButtonLink to="/trust/setup" size="sm" variant="secondary">
                    Open checklist
                  </ButtonLink>
                }
              >
                <div className={styles.progress}>
                  <span>
                    {data.checklist.done} of {data.checklist.total} done
                    {data.checklist.next && (
                      <>
                        . Next: <Link to={data.checklist.next.to}>{data.checklist.next.title}</Link>
                      </>
                    )}
                  </span>
                  <ProgressBar value={data.checklist.done} max={data.checklist.total} label="Setup progress" />
                </div>
              </Card>
            )}

            <div className={styles.cols}>
              <Card
                title="Schools"
                actions={
                  caps.editSetup && (
                    <ButtonLink to="/schools/new/basics" size="sm" variant="secondary">
                      Create school
                    </ButtonLink>
                  )
                }
              >
                {data.schools.length === 0 ? (
                  <EmptyState icon={School} title="No schools yet">
                    {caps.editSetup ? 'Create the first school to start admissions, fees and attendance.' : 'Schools appear here once the Trust has created them.'}
                  </EmptyState>
                ) : (
                  <ul className={styles.schoolList}>
                    {data.schools.map((s) => (
                      <li key={s.id} className={styles.schoolRow}>
                        <span className={styles.docName}>
                          <Link to={`/schools/${s.id}`}>
                            <strong>{s.name}</strong>
                          </Link>
                          <span className={styles.docMeta}>Code {s.code}</span>
                        </span>
                        <Badge tone={SCHOOL_STATUS[s.status].tone}>{SCHOOL_STATUS[s.status].label}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card
                title="Subscription"
                actions={
                  <ButtonLink to="/trust/billing" size="sm" variant="secondary">
                    Open billing
                  </ButtonLink>
                }
              >
                <KeyValueList
                  items={[
                    { label: 'Needs payment', value: data.billing.needAttention === 0 ? 'Nothing' : `${data.billing.needAttention} ${data.billing.needAttention === 1 ? 'school' : 'schools'}` },
                    { label: 'Next renewal', value: data.billing.nextEnd ? `${data.billing.nextEnd.schoolName}, ${formatDate(data.billing.nextEnd.endsOn)}` : '' },
                    { label: 'Free trial', value: data.trial ? `Ends on ${formatDate(data.trial.endsOn)}` : data.billing.trialAvailable ? 'Starts when your first school goes Live' : 'Used' },
                  ]}
                />
                <p className={styles.docMeta}>Each school has its own plan and payment.</p>
              </Card>

              <Card
                title="Members"
                actions={
                  <ButtonLink to="/trust/members" size="sm" variant="secondary">
                    {caps.manageMembers ? 'Manage members' : 'View members'}
                  </ButtonLink>
                }
              >
                <p>
                  <strong>{data.members.active}</strong> active
                  {data.members.pending > 0 && <>, {data.members.pending} invited</>}
                  {data.members.expired > 0 && <>, {data.members.expired} expired</>}
                </p>
                {data.pendingInvites.length > 0 && (
                  <ul className={styles.schoolList}>
                    {data.pendingInvites.map((m) => (
                      <li key={m.id} className={styles.schoolRow}>
                        <span className={styles.docName}>
                          <strong>{m.name}</strong>
                          <span className={styles.docMeta}>
                            {m.governanceRole}, {m.level}
                          </span>
                        </span>
                        <Badge tone={m.status === 'pending' ? 'warning' : 'danger'}>{m.status === 'pending' ? 'Invite pending' : 'Expired'}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              {level === 'Approver' && (
                <Card title="Waiting for you">
                  <EmptyState icon={Inbox} title="Nothing is waiting for you">
                    Requests that need your approval will appear here.
                  </EmptyState>
                </Card>
              )}
            </div>
          </>
        )}
      </QueryState>
    </div>
  );
}
