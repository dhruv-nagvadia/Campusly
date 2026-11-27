import { BellOff, Clock, Megaphone, MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState, type ReactNode } from 'react';
import type { CommunicationHomeDto } from '@/api/dto/communication';
import { errorMessage } from '@/api/dto/common';
import { useGetCommunicationHomeQuery, useRunDueStepsMutation } from '@/api/endpoints/communication';
import { useAppSelector } from '@/app/hooks';
import { Alert, Button, ButtonLink, Card, Skeleton, useToast } from '@/components/ui';
import type { RoleKey } from '@/domain/roles';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import styles from './NoticeHome.module.css';

/** Roles that always get a card here, so they see a skeleton or a retry line; every other role draws nothing until the server says there is something. */
const USUAL_ROLES: readonly RoleKey[] = ['principal', 'administrative_officer', 'staff'];
/** Roles that may approve a teacher's circular: they get "Circulars waiting" only when something waits. */
const APPROVER_ROLES: readonly RoleKey[] = ['vice_principal', 'coordinator', 'section_head'];

interface TileProps {
  label: string;
  value: string;
  hint?: string;
  /** Where the number leads, when there is something to open. */
  to?: string;
  /** What the link says to a screen reader after the number. */
  action?: string;
}

function Tile({ label, value, hint, to, action }: TileProps) {
  return (
    <li className={styles.tile}>
      <span className={styles.tileLabel}>{label}</span>
      {to ? (
        <Link to={to} className={styles.tileLink}>
          {value}
          <span className="sr-only">{` ${label.toLowerCase()}. ${action ?? 'Open'}`}</span>
        </Link>
      ) : (
        <span className={styles.tileValue}>{value}</span>
      )}
      {hint && <span className={styles.tileHint}>{hint}</span>}
    </li>
  );
}

/** "Message credits" with the one button that releases the steps that are due (no clock in the demo). Administrative Officer and Principal only. */
function CreditsCard({ schoolId, credits }: { schoolId: string; credits: number }) {
  const toast = useToast();
  const [run, { isLoading }] = useRunDueStepsMutation();
  const [failure, setFailure] = useState<string | null>(null);

  const release = async () => {
    setFailure(null);
    try {
      const r = await run({ schoolId }).unwrap();
      toast(r.message);
    } catch (e) {
      setFailure(errorMessage(e));
    }
  };

  return (
    <Card icon={MessageSquare} tone="info" title="Message credits">
      <div className={styles.stack}>
        <div className={styles.creditRow}>
          <p className={styles.line}>{`${credits.toLocaleString('en-IN')} ${credits === 1 ? 'credit' : 'credits'} left.`}</p>
          <Button size="sm" variant="secondary" loading={isLoading} onClick={() => void release()}>
            Run due steps now
          </Button>
        </div>
        {failure && (
          <Alert
            tone="danger"
            action={
              <Button size="sm" variant="secondary" disabled={isLoading} onClick={() => void release()}>
                Try again
              </Button>
            }
          >
            {failure}
          </Alert>
        )}
      </div>
    </Card>
  );
}

function couldNotDeliverTile(schoolId: string, n: number): ReactNode {
  return (
    <Tile
      label="Could not deliver"
      value={String(n)}
      hint={n > 0 ? 'Check their mobile numbers.' : 'Every family can be reached.'}
      {...(n > 0 ? { to: `/schools/${schoolId}/communication/undelivered`, action: 'Open the list' } : {})}
    />
  );
}

function LeaderCards({ schoolId, roleKey, data }: { schoolId: string; roleKey: RoleKey; data: CommunicationHomeDto }) {
  const principal = roleKey === 'principal';
  const office = roleKey === 'administrative_officer';
  const waiting = data.waitingForApproval;
  const showCredits = (principal || office) && data.credits !== null;
  return (
    <>
      {principal && (
        <Card icon={Megaphone} tone="accent" title="Circulars">
          <ul className={styles.tiles} aria-label="Circulars">
            <Tile
              label="Circulars waiting"
              value={String(waiting)}
              hint="Waiting for approval"
              {...(waiting > 0 ? { to: '/school/approvals', action: 'Open approvals' } : {})}
            />
            <Tile
              label="Unread rate"
              value={data.unreadPercent === null ? '-' : `${data.unreadPercent}%`}
              hint={data.unreadPercent === null ? 'Nothing to measure yet' : 'Recent circulars'}
              to={`/schools/${schoolId}/circulars`}
              action="Open circulars"
            />
            {couldNotDeliverTile(schoolId, data.couldNotDeliver)}
          </ul>
        </Card>
      )}
      {!principal && APPROVER_ROLES.includes(roleKey) && waiting > 0 && (
        <Card icon={Megaphone} tone="accent" title="Circulars">
          <ul className={styles.tiles} aria-label="Circulars">
            <Tile label="Circulars waiting" value={String(waiting)} hint="Waiting for approval" to="/school/approvals" action="Open approvals" />
          </ul>
        </Card>
      )}
      {office && (
        <Card icon={BellOff} tone="danger" title="Could not deliver">
          <ul className={styles.tiles} aria-label="Could not deliver">
            {couldNotDeliverTile(schoolId, data.couldNotDeliver)}
          </ul>
        </Card>
      )}
      {showCredits && data.credits !== null && <CreditsCard schoolId={schoolId} credits={data.credits} />}
    </>
  );
}

/**
 * Flow 14a-1: circulars and notices on Home, one card or more per role. The Principal sees Circulars (waiting, unread rate, could not deliver) and Message credits,
 * the Administrative Officer Could not deliver and Message credits, an approver Circulars waiting, a teacher Awaiting approval, and any staff role Notices (n).
 * The cards never block Home: loading is a skeleton and a failure is one small retry line.
 */
export function NoticeHomeCards() {
  const workspace = useAppSelector(selectActiveWorkspace);
  const inSchool = workspace?.kind === 'school' && workspace.roleKey !== 'parent' && workspace.roleKey !== 'student';
  const schoolId = inSchool ? (workspace.school?.id ?? '') : '';
  const roleKey = inSchool ? workspace.roleKey : null;
  const usual = roleKey !== null && USUAL_ROLES.includes(roleKey);
  const { data, isLoading, isError, refetch } = useGetCommunicationHomeQuery({ schoolId }, { skip: !schoolId });
  if (!schoolId || roleKey === null) return null;

  if (isLoading) {
    return usual ? (
      <Card icon={Megaphone} tone="accent" title="Circulars and notices">
        <Skeleton lines={3} />
      </Card>
    ) : null;
  }
  if (isError || !data) {
    if (!usual) return null;
    return (
      <Card icon={Megaphone} tone="accent" title="Circulars and notices">
        <div className={styles.stack}>
          <p className={styles.muted}>Circulars could not be loaded.</p>
          <div>
            <Button size="sm" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  const noticesCard = data.unreadNotices > 0 || roleKey === 'staff';
  return (
    <>
      <LeaderCards schoolId={schoolId} roleKey={roleKey} data={data} />
      {roleKey === 'teacher' && data.myAwaiting > 0 && (
        <Card icon={Clock} tone="warning" title="Awaiting approval">
          <div className={styles.stack}>
            <p className={styles.line}>{`${data.myAwaiting} of your ${data.myAwaiting === 1 ? 'circular is' : 'circulars are'} waiting for approval.`}</p>
            <div className={styles.buttons}>
              <ButtonLink to={`/schools/${schoolId}/my-circulars`} size="sm" variant="secondary">
                Open class circulars
              </ButtonLink>
            </div>
          </div>
        </Card>
      )}
      {noticesCard && (
        <Card icon={Megaphone} tone="accent" title={`Notices (${data.unreadNotices})`}>
          <div className={styles.stack}>
            <p className={styles.line}>{data.unreadNotices > 0 ? `${data.unreadNotices} unread ${data.unreadNotices === 1 ? 'notice' : 'notices'}.` : 'No unread notices.'}</p>
            <div className={styles.buttons}>
              <ButtonLink to={`/schools/${schoolId}/notices`} size="sm" variant="secondary">
                Open notices
              </ButtonLink>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}
