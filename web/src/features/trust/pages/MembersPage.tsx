import { Search, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { MemberDto } from '@/api/dto/trust';
import { useGetTrustMembersQuery, useResendInviteMutation } from '@/api/endpoints/trust';
import { Avatar, Badge, Button, Card, DataTable, EmptyState, PageHeader, TextField, useToast, type BadgeTone, type Column } from '@/components/ui';
import { ACCESS_DESCRIPTIONS, ACCESS_LEVELS, MAX_OWNERS, type AccessLevel } from '@/domain/access';
import { formatDate, formatMobile, formatRelative } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { MakeOwnerModal } from '../parts/MakeOwnerModal';
import { MemberFormDrawer } from '../parts/MemberFormDrawer';
import { QueryState } from '@/components/layout/QueryState';
import { ReadOnlyBanner } from '../parts/ReadOnlyBanner';
import { RemoveMemberModal } from '../parts/RemoveMemberModal';
import { useTrust } from '../useTrust';
import styles from '../trust.module.css';

const LEVEL_TONE: Record<AccessLevel, BadgeTone> = { Owner: 'accent', 'Full access': 'info', Approver: 'neutral', 'View only': 'neutral' };

type Dialog = { kind: 'invite' } | { kind: 'edit' | 'owner' | 'remove'; member: MemberDto } | null;

/** Flow 3, screen 7: Governance members. Table of the people who run the Trust, with the Access levels card. */
export function MembersPage() {
  useDocumentTitle('Governance members');
  const toast = useToast();
  const { caps } = useTrust();
  const { data, isLoading, error, refetch } = useGetTrustMembersQuery();
  const [resend, { isLoading: resending }] = useResendInviteMutation();
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [search, setSearch] = useState('');

  const shown = useMemo(() => {
    const members = data?.members ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => [m.name, m.mobile, m.governanceRole, m.level].some((v) => v.toLowerCase().includes(q)));
  }, [data, search]);
  const onlyYou = data?.members.length === 1 && data.members[0]?.isYou;

  const onResend = async (m: MemberDto) => {
    setResendingId(m.id);
    try {
      await resend(m.id).unwrap();
      toast(`Invite sent again to ${formatMobile(m.mobile)}`);
    } catch (e) {
      toast(errorMessage(e), 'danger');
    } finally {
      setResendingId(null);
    }
  };

  /** Why Edit or Remove is unavailable, or null when it is allowed. */
  const editBlock = (m: MemberDto) => (m.level === 'Owner' && !caps.manageOwners ? 'Only an Owner can edit another Owner' : null);
  const removeBlock = (m: MemberDto) => {
    if (m.isYou) return 'You cannot remove yourself';
    if (m.level === 'Owner' && !caps.manageOwners) return 'Only an Owner can edit another Owner';
    if (m.level === 'Owner' && (data?.ownerCount ?? 0) < 2) return 'A Trust must keep at least one Owner';
    return null;
  };
  const canMakeOwner = (m: MemberDto) => caps.manageOwners && m.status === 'active' && m.level !== 'Owner' && (data?.ownerCount ?? 0) < MAX_OWNERS;

  const actions = (m: MemberDto) => {
    if (!caps.manageMembers) return null;
    const eb = editBlock(m);
    const rb = removeBlock(m);
    return (
      <div className={styles.rowActions}>
        {m.status !== 'active' && (
          <Button size="sm" variant="secondary" loading={resending && resendingId === m.id} onClick={() => void onResend(m)}>
            Resend
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={!!eb} title={eb ?? undefined} aria-label={`Edit ${m.name}${eb ? `. ${eb}` : ''}`} onClick={() => setDialog({ kind: 'edit', member: m })}>
          Edit
        </Button>
        {canMakeOwner(m) && (
          <Button size="sm" variant="ghost" aria-label={`Make ${m.name} an Owner`} onClick={() => setDialog({ kind: 'owner', member: m })}>
            Make owner
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={!!rb} title={rb ?? undefined} aria-label={`Remove ${m.name}${rb ? `. ${rb}` : ''}`} onClick={() => setDialog({ kind: 'remove', member: m })}>
          Remove
        </Button>
      </div>
    );
  };

  const columns: Column<MemberDto>[] = [
    { key: 'member', header: 'Member', width: '26%', cell: (m) => <PersonCell m={m} /> },
    { key: 'role', header: 'Role', cell: (m) => m.governanceRole },
    { key: 'access', header: 'Access', cell: (m) => <Badge tone={LEVEL_TONE[m.level]}>{m.level}</Badge> },
    { key: 'schools', header: 'Schools', cell: (m) => m.schoolsLabel },
    { key: 'status', header: 'Status', cell: (m) => <StatusCell m={m} /> },
    ...(caps.manageMembers ? [{ key: 'actions', header: 'Actions', align: 'right' as const, cell: actions }] : []),
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Governance members"
        subtitle="Chairman, trustees, MD and other governance roles, with what each can do."
        actions={
          caps.manageMembers ? (
            <Button iconLeft={<UserPlus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'invite' })}>
              Invite member
            </Button>
          ) : undefined
        }
      />
      <ReadOnlyBanner />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()}>
        {data && (
          <div className={cn(styles.cols, styles.colsWide)}>
            <div className={styles.stack}>
              {onlyYou ? (
                <Card>
                  <EmptyState
                    icon={Users}
                    title="You are the only member."
                    actions={
                      caps.manageMembers ? (
                        <Button iconLeft={<UserPlus size={16} aria-hidden="true" />} onClick={() => setDialog({ kind: 'invite' })}>
                          Invite member
                        </Button>
                      ) : undefined
                    }
                  >
                    Invite the people who run the Trust.
                  </EmptyState>
                </Card>
              ) : (
                <>
                  <TextField
                    label="Search members"
                    hideLabel
                    type="search"
                    placeholder="Search by name, mobile or role"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    prefixNode={<Search size={16} aria-hidden="true" />}
                  />
                  {shown.length === 0 ? (
                    <Card>
                      <EmptyState icon={Search} title="No members match your search">
                        Try a different name, mobile number or role.
                      </EmptyState>
                    </Card>
                  ) : (
                    <>
                      <div className={styles.tableOnly}>
                        <DataTable caption="Governance members" columns={columns} rows={shown} rowKey={(m) => m.id} />
                      </div>
                      <div className={styles.cardsOnly}>
                        {shown.map((m) => (
                          <article key={m.id} className={styles.itemCard}>
                            <div className={styles.itemHead}>
                              <PersonCell m={m} />
                              <Badge tone={LEVEL_TONE[m.level]}>{m.level}</Badge>
                            </div>
                            <span className={styles.docMeta}>
                              {m.governanceRole} · {m.schoolsLabel}
                            </span>
                            <StatusCell m={m} />
                            {actions(m)}
                            {caps.manageMembers && (editBlock(m) ?? removeBlock(m)) && <span className={styles.docMeta}>{editBlock(m) ?? removeBlock(m)}</span>}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
            <Card title="Access levels">
              <ul className={styles.levels}>
                {ACCESS_LEVELS.map((l) => (
                  <li key={l} className={styles.level}>
                    <Badge tone={LEVEL_TONE[l]}>{l}</Badge>
                    <span className={styles.muted}>{ACCESS_DESCRIPTIONS[l]}</span>
                  </li>
                ))}
              </ul>
              <p className={styles.muted}>
                {data.ownerCount} of {data.maxOwners} owners.{data.ownerCount >= data.maxOwners ? ' A Trust can have at most 2 Owners.' : ''}
              </p>
            </Card>
          </div>
        )}
      </QueryState>

      {dialog?.kind === 'invite' && data && <MemberFormDrawer schools={data.schools} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'edit' && data && <MemberFormDrawer member={dialog.member} schools={data.schools} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'owner' && <MakeOwnerModal member={dialog.member} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'remove' && <RemoveMemberModal member={dialog.member} onClose={() => setDialog(null)} />}
    </div>
  );
}

function PersonCell({ m }: { m: MemberDto }) {
  return (
    <span className={styles.person}>
      <Avatar name={m.name} />
      <span className={styles.personText}>
        <span className={styles.nameLine}>
          {m.name}
          {m.isYou && <Badge tone="neutral">You</Badge>}
        </span>
        <span className={styles.docMeta}>{formatMobile(m.mobile)}</span>
      </span>
    </span>
  );
}

function StatusCell({ m }: { m: MemberDto }) {
  if (m.status === 'active') {
    return (
      <span className={styles.docName}>
        <span>
          <Badge tone="success">Active</Badge>
        </span>
        {m.lastActiveAt && <span className={styles.docMeta}>Last active {formatRelative(m.lastActiveAt)}</span>}
      </span>
    );
  }
  if (m.status === 'pending') {
    return (
      <span className={styles.docName}>
        <span>
          <Badge tone="warning">Invite pending</Badge>
        </span>
        {m.invitedAt && <span className={styles.docMeta}>Sent {formatDate(m.invitedAt)}</span>}
      </span>
    );
  }
  return (
    <span className={styles.docName}>
      <span>
        <Badge tone="danger">Expired</Badge>
      </span>
      {m.expiresAt && <span className={styles.docMeta}>Expired {formatDate(m.expiresAt)}</span>}
    </span>
  );
}
