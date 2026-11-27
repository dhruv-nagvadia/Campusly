import { Eye, EyeOff, MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { IdentityDto, StaffDto } from '@/api/dto/staff';
import { useGetMyStaffProfileQuery, useGetStaffMemberQuery, useRemoveIdentityMutation, useResendStaffInviteMutation, useRevealIdentityMutation } from '@/api/endpoints/staff';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Button, Card, KeyValueList, PageHeader, Tabs, useToast } from '@/components/ui';
import { ACCESS_ROLE_LABELS, EMPLOYMENT_LABELS, GENDER_LABELS } from '@/domain/staff';
import { formatDate, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { BlockAccessModal } from '../parts/BlockAccessModal';
import { ConfirmDeleteModal } from '../parts/ConfirmDeleteModal';
import { CorrectionModal } from '../parts/CorrectionModal';
import { DocumentsTab } from '../parts/DocumentsTab';
import { GiveLoginModal } from '../parts/GiveLoginModal';
import { AppAccessBadge, StaffStatusBadge } from '../parts/StaffBadges';
import { StaffFormDrawer } from '../parts/StaffFormDrawer';
import { StatusModal, type StatusKind } from '../parts/StatusModals';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../staff.module.css';

type TabId = 'details' | 'job' | 'documents' | 'access';
type Dialog = { kind: 'edit' } | { kind: 'login' } | { kind: 'access'; action: 'block' | 'unblock' } | { kind: 'status'; status: StatusKind } | { kind: 'correction' } | null;

/** Flow 5, screens 8 to 12: one person. `staffId` "me" opens the signed-in person's own record, read-only. */
export function StaffProfilePage() {
  const { schoolId } = useSchoolArea();
  const { staffId = '' } = useParams();
  const mine = staffId === 'me';
  const other = useGetStaffMemberQuery({ schoolId, staffId }, { skip: mine });
  const own = useGetMyStaffProfileQuery(schoolId, { skip: !mine });
  const { data, isLoading, error, refetch } = mine ? own : other;
  useDocumentTitle(data?.name ?? 'Staff profile');
  return (
    <div className={styles.page}>
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={6}>
        {data && <Profile staff={data} mine={mine} />}
      </QueryState>
    </div>
  );
}

function Profile({ staff, mine }: { staff: StaffDto; mine: boolean }) {
  const { isTrust } = useSchoolArea();
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('details');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [resend, resending] = useResendStaffInviteMutation();
  const close = () => setDialog(null);
  const { can } = staff;

  const sendInvite = async () => {
    setInviteError(null);
    try {
      await resend({ schoolId: staff.schoolId, staffId: staff.id }).unwrap();
      toast(`Invite sent to ${staff.name}`);
    } catch (e) {
      setInviteError(errorMessage(e));
    }
  };

  const breadcrumb = isTrust
    ? [{ label: 'Schools', to: '/schools' }, { label: staff.schoolName, to: `/schools/${staff.schoolId}` }, { label: 'Staff', to: `/schools/${staff.schoolId}/staff` }, { label: staff.name }]
    : mine
      ? undefined
      : [{ label: 'Staff', to: `/schools/${staff.schoolId}/staff` }, { label: staff.name }];

  return (
    <>
      <PageHeader
        title={mine ? 'My profile' : staff.name}
        subtitle={`${staff.id} · ${staff.designation}, ${staff.department}`}
        breadcrumb={breadcrumb}
        actions={
          <div className={styles.pageActions}>
            {can.askCorrection && (
              <Button variant="secondary" iconLeft={<MessageSquare size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'correction' })}>
                Ask for a correction
              </Button>
            )}
            {can.edit && staff.status === 'active' && (
              <Button variant="secondary" onClick={() => setDialog({ kind: 'status', status: 'notice' })}>
                Put on notice
              </Button>
            )}
            {can.edit && staff.status === 'notice' && (
              <Button variant="secondary" onClick={() => setDialog({ kind: 'status', status: 'cancel_notice' })}>
                Cancel notice
              </Button>
            )}
            {can.status && staff.status !== 'left' && (
              <Button variant="secondary" onClick={() => setDialog({ kind: 'status', status: 'left' })}>
                Mark as left
              </Button>
            )}
            {can.reinstate && <Button onClick={() => setDialog({ kind: 'status', status: 'reinstate' })}>Reinstate</Button>}
            {can.edit && (
              <Button iconLeft={<Pencil size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'edit' })}>
                Edit
              </Button>
            )}
          </div>
        }
      />

      <div className={styles.profileHead}>
        <Avatar name={staff.name} size="lg" />
        <div className={styles.profileText}>
          <span className={styles.inline}>
            <StaffStatusBadge status={staff.status} />
            <AppAccessBadge access={staff.access} prefix="App: " />
            {staff.leadership.map((l) => (
              <Badge key={l} tone="accent">
                {l}
              </Badge>
            ))}
            {staff.otherSchools.length > 0 && <Badge tone="info">Also at {staff.otherSchools.join(', ')}</Badge>}
          </span>
          <span className={styles.muted}>{formatMobile(staff.mobile)}{staff.sharedNumber ? ' (shared number)' : ''}</span>
        </div>
      </div>

      {staff.readOnlyReason && !mine && <Alert tone="info">{staff.readOnlyReason}</Alert>}
      {mine && <Alert tone="info">This is your record. To change something, use Ask for a correction.</Alert>}
      {staff.status === 'notice' && staff.lastWorkingDay && <Alert tone="warning">On notice. The last working day is {formatDate(staff.lastWorkingDay)}.</Alert>}
      {staff.status === 'left' && staff.reinstateUntil && can.reinstate && <Alert tone="info">Left on {formatDate(staff.leftOn ?? '')}. You can reinstate until {formatDate(staff.reinstateUntil)}.</Alert>}
      {staff.policeMissing && (
        <Alert tone="warning" title="Police verification is missing" action={can.documents ? <Button size="sm" variant="secondary" onClick={() => setTab('documents')}>Open documents</Button> : undefined}>
          A {staff.designation} needs a police verification certificate on file.
        </Alert>
      )}

      <Tabs
        label="Profile sections"
        value={tab}
        onChange={(id) => setTab(id as TabId)}
        items={[
          { id: 'details', label: 'Details' },
          { id: 'job', label: 'Job' },
          { id: 'documents', label: 'Documents', hidden: !can.documents },
          { id: 'access', label: 'Access' },
        ]}
      />

      <div role="tabpanel" className={styles.stack}>
        {tab === 'details' && (
          <div className={styles.cols}>
            <Card title="Personal details">
              <KeyValueList
                items={[
                  { label: 'Full name', value: staff.name },
                  { label: 'Mobile', value: `${formatMobile(staff.mobile)}${staff.sharedNumber ? ' (shared)' : ''}` },
                  { label: 'Email', value: staff.email },
                  { label: 'Gender', value: staff.gender ? GENDER_LABELS[staff.gender] : '' },
                  { label: 'Date of birth', value: staff.dob ? formatDate(staff.dob) : '' },
                  { label: 'Address', value: staff.address },
                  { label: 'Qualifications', value: staff.qualifications },
                ]}
              />
            </Card>
            <IdentityCard staff={staff} />
          </div>
        )}

        {tab === 'job' && (
          <div className={styles.cols}>
            <Card title="Job">
              <KeyValueList
                items={[
                  { label: 'Employee code', value: staff.id },
                  { label: 'Department', value: staff.secondDepartment ? `${staff.department} and ${staff.secondDepartment}` : staff.department },
                  { label: 'Designation', value: `${staff.designation} (level ${staff.level})` },
                  { label: 'Reports to', value: staff.manager ? `${staff.manager.designation}${staff.manager.holders.length > 0 ? `: ${staff.manager.holders.join(', ')}` : ''}` : 'Nobody' },
                  { label: 'Employment type', value: EMPLOYMENT_LABELS[staff.employmentType] },
                  { label: 'Joined', value: formatDate(staff.joiningDate) },
                  ...(staff.teaching ? [{ label: 'Weekly period limit', value: staff.weeklyPeriodLimit ? String(staff.weeklyPeriodLimit) : 'Not set' }] : []),
                  ...(staff.teaching ? [{ label: 'Subjects they can teach', value: staff.subjects.length > 0 ? staff.subjects.map((s) => s.name).join(', ') : 'Not set' }] : []),
                ]}
              />
            </Card>
            <Card title="Status">
              <KeyValueList
                items={[
                  { label: 'Status', value: <StaffStatusBadge status={staff.status} /> },
                  ...(staff.lastWorkingDay ? [{ label: 'Last working day', value: formatDate(staff.lastWorkingDay) }] : []),
                  ...(staff.leftOn ? [{ label: 'Left on', value: formatDate(staff.leftOn) }] : []),
                  ...(staff.leftReason ? [{ label: 'Reason', value: staff.leftReason }] : []),
                  { label: 'Other schools', value: staff.otherSchools.length > 0 ? staff.otherSchools.join(', ') : 'None' },
                ]}
              />
            </Card>
          </div>
        )}

        {tab === 'documents' && can.documents && <DocumentsTab schoolId={staff.schoolId} staffId={staff.id} staffName={staff.name} />}

        {tab === 'access' && (
          <Card
            title="App access"
            actions={
              <span className={styles.inline}>
                {can.giveLogin && (
                  <Button size="sm" onClick={() => setDialog({ kind: 'login' })}>
                    Give app login
                  </Button>
                )}
                {can.resendInvite && (
                  <Button size="sm" variant="secondary" onClick={() => void sendInvite()} loading={resending.isLoading}>
                    {staff.access === 'invited' ? 'Resend invite' : 'Send invite'}
                  </Button>
                )}
                {can.blockAccess && (
                  <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: 'access', action: 'block' })}>
                    Block access
                  </Button>
                )}
                {can.unblockAccess && (
                  <Button size="sm" onClick={() => setDialog({ kind: 'access', action: 'unblock' })}>
                    Unblock access
                  </Button>
                )}
              </span>
            }
          >
            <div className={styles.stack}>
              {inviteError && <Alert tone="danger">{inviteError}</Alert>}
              <KeyValueList
                items={[
                  { label: 'Access', value: <AppAccessBadge access={staff.access} /> },
                  { label: 'Role', value: `${ACCESS_ROLE_LABELS[staff.role]}${staff.roleChanged ? ' (changed for this person)' : ''}` },
                  { label: 'Sign-in mobile', value: staff.sharedNumber ? 'None yet. The number on file is not their own.' : formatMobile(staff.mobile) },
                  ...(staff.block ? [{ label: 'Blocked', value: `${formatDate(staff.block.on)} by ${staff.block.by}: ${staff.block.reason}` }] : []),
                ]}
              />
              {staff.access === 'invited' && <p className={styles.muted}>The invite has not been accepted yet. You can send it up to 3 times a day.</p>}
              {staff.access === 'ended' && <p className={styles.muted}>App access ended when this person left.</p>}
              {staff.access === 'blocked' && <p className={styles.muted}>Signed out and cannot sign in. The staff record is unchanged.</p>}
              {staff.sharedNumber && staff.access !== 'no_login' && staff.access !== 'ended' && <p className={styles.muted}>Added with a shared number, so there is no login. When the person has their own number, use Give app login.</p>}
              {staff.access === 'no_login' && <p className={styles.muted}>This designation has no app login.</p>}
            </div>
          </Card>
        )}
      </div>

      {dialog?.kind === 'edit' && <StaffFormDrawer schoolId={staff.schoolId} staff={staff} onClose={close} />}
      {dialog?.kind === 'login' && <GiveLoginModal staff={staff} onClose={close} />}
      {dialog?.kind === 'access' && <BlockAccessModal staff={staff} action={dialog.action} onClose={close} />}
      {dialog?.kind === 'status' && <StatusModal kind={dialog.status} schoolId={staff.schoolId} staff={staff} onClose={close} />}
      {dialog?.kind === 'correction' && <CorrectionModal schoolId={staff.schoolId} onClose={close} />}
    </>
  );
}

/** PAN and Aadhaar stay masked. Showing them asks the server, which logs who looked. */
function IdentityCard({ staff }: { staff: StaffDto }) {
  const [reveal, { isLoading }] = useRevealIdentityMutation();
  const [remove] = useRemoveIdentityMutation();
  const [shown, setShown] = useState<IdentityDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const { identity, can } = staff;
  const none = !identity.hasPan && !identity.hasAadhaar;

  const show = async () => {
    setError(null);
    try {
      setShown(await reveal({ schoolId: staff.schoolId, staffId: staff.id }).unwrap());
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Card title="Identity">
      <div className={styles.stack}>
        {error && <Alert tone="danger">{error}</Alert>}
        {none ? (
          <p className={styles.muted}>No PAN or Aadhaar on record.</p>
        ) : (
          <>
            <div className={styles.idRow}>
              <KeyValueList
                items={[
                  { label: 'PAN', value: shown ? shown.pan : identity.panMasked },
                  { label: 'Aadhaar', value: shown ? `XXXX XXXX ${shown.aadhaarLast4}` : identity.aadhaarMasked },
                  { label: 'Consent', value: identity.consent ? 'Given' : 'Not recorded' },
                ]}
              />
              {can.identity &&
                (shown ? (
                  <Button size="sm" variant="secondary" iconLeft={<EyeOff size={16} aria-hidden="true" />} onClick={() => setShown(null)}>
                    Hide
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" iconLeft={<Eye size={16} aria-hidden="true" />} onClick={() => void show()} loading={isLoading}>
                    Show
                  </Button>
                ))}
            </div>
            {can.identity && <p className={styles.small}>Every time these details are shown, it is logged with your name.</p>}
            {can.identity && can.edit && (
              <div>
                <Button size="sm" variant="secondary" iconLeft={<Trash2 size={16} aria-hidden="true" />} onClick={() => setRemoving(true)}>
                  Remove PAN and Aadhaar
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      {removing && (
        <ConfirmDeleteModal
          title="Remove PAN and Aadhaar?"
          body={`The saved PAN, Aadhaar and consent of ${staff.name} will be deleted. This cannot be undone. You can add them again by editing the record. The log keeps your name and the time, not the numbers.`}
          action="Remove details"
          done="PAN and Aadhaar removed"
          onConfirm={() => remove({ schoolId: staff.schoolId, staffId: staff.id }).unwrap().then(() => setShown(null))}
          onClose={() => setRemoving(false)}
        />
      )}
    </Card>
  );
}
