import { PhoneCall } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { FollowupDto } from '@/api/dto/attendanceLeave';
import { useGetFollowupsQuery } from '@/api/endpoints/attendanceLeave';
import { QueryState } from '@/components/layout/QueryState';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  type Column,
} from '@/components/ui';
import { FOLLOWUP_LABELS, FOLLOWUP_STATUSES, type FollowupStatus } from '@/domain/attendanceLeave';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { FollowupDrawer } from '../parts/FollowupDrawer';
import { FollowupLevelBadge } from '../parts/FollowupBadges';
import styles from '../followups.module.css';

const EMPTY_TEXT: Record<FollowupStatus, string> = {
  to_call: 'No follow-ups to call.',
  contacted: 'No follow-ups where the parent is contacted.',
  closed: 'No closed follow-ups.',
};
const COUNT_KEY = { to_call: 'to_call', contacted: 'contacted', closed: 'closed' } as const;

const isStatus = (v: string | null): v is FollowupStatus =>
  !!v && (FOLLOWUP_STATUSES as readonly string[]).includes(v);

/** Flow 13c, screen C4: a task per child absent for several working days in a row; call the parent, log the call, close it. */
export function FollowupsPage() {
  const { schoolId } = useSchoolArea();
  useDocumentTitle('Follow-ups');
  const [params, setParams] = useSearchParams();
  const tab: FollowupStatus = isStatus(params.get('tab'))
    ? (params.get('tab') as FollowupStatus)
    : 'to_call';
  const divisionId = params.get('divisionId') ?? '';
  const { data, currentData, isLoading, isFetching, error, refetch } = useGetFollowupsQuery({
    schoolId,
    status: tab,
    ...(divisionId ? { divisionId } : {}),
  });

  const [openId, setOpenId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<FollowupDto | null>(null);

  const go = (patch: { tab?: FollowupStatus; divisionId?: string }) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (patch.tab) next.set('tab', patch.tab);
        if (patch.divisionId !== undefined) {
          if (patch.divisionId) next.set('divisionId', patch.divisionId);
          else next.delete('divisionId');
        }
        return next;
      },
      { replace: true },
    );

  const open = (f: FollowupDto) => {
    setOpenId(f.id);
    setSnapshot(f);
  };
  // The drawer shows the follow-up as the server last returned it (a call may move it to another tab, out of the list).
  const live = openId && snapshot && snapshot.id === openId ? snapshot : null;
  const close = () => {
    setOpenId(null);
    setSnapshot(null);
  };

  const items = currentData?.items;

  const columns: Column<FollowupDto>[] = [
    {
      key: 'student',
      header: 'Student',
      cell: (r) => (
        <span className={styles.cellName}>
          <strong>{r.studentName}</strong>
          <span className={styles.small}>{r.divisionLabel}</span>
        </span>
      ),
    },
    {
      key: 'since',
      header: 'Absent since',
      cell: (r) => (
        <span className={styles.cellName}>
          <span>{r.sinceText}</span>
          <span
            className={styles.small}
          >{`${r.days} ${r.days === 1 ? 'day' : 'days'} in a row`}</span>
        </span>
      ),
    },
    {
      key: 'level',
      header: 'Level',
      cell: (r) => (
        <span className={styles.badges}>
          <FollowupLevelBadge followup={r} />
          {r.escalated && <Badge tone="danger">Escalated</Badge>}
        </span>
      ),
    },
    {
      key: 'guardian',
      header: 'Guardian',
      cell: (r) =>
        r.primary ? (
          <span className={styles.cellName}>
            <span>{r.primary.name}</span>
            <span className={styles.small}>{r.primary.mobile}</span>
          </span>
        ) : (
          '-'
        ),
    },
    { key: 'owner', header: 'Owner', cell: (r) => r.ownerName ?? '-' },
    {
      key: 'note',
      header: 'Last note',
      cell: (r) => <span className={styles.note}>{r.lastNote ?? '-'}</span>,
    },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      cell: (r) => (
        <Button
          size="sm"
          variant={r.status === 'closed' ? 'secondary' : 'primary'}
          onClick={() => open(r)}
        >
          {r.status === 'closed' ? 'View' : 'Log call'}
          <span className="sr-only">{` for ${r.studentName}`}</span>
        </Button>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Follow-ups"
        subtitle="Children who have been absent for several working days in a row. Call the parent and log the call."
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <div className={styles.stack}>
            <Tabs
              label="Follow-ups"
              value={tab}
              onChange={(id) => isStatus(id) && go({ tab: id })}
              items={FOLLOWUP_STATUSES.map((s) => ({
                id: s,
                label: FOLLOWUP_LABELS[s],
                count: data.counts[COUNT_KEY[s]],
              }))}
            />
            <Card padded={false}>
              <div className={styles.filters}>
                <Select
                  label="Division"
                  value={divisionId}
                  onChange={(e) => go({ divisionId: e.target.value })}
                  options={[
                    { value: '', label: 'All divisions' },
                    ...data.divisions.map((d) => ({ value: d.id, label: d.label })),
                  ]}
                />
              </div>
            </Card>
            <div
              role="tabpanel"
              aria-label={FOLLOWUP_LABELS[tab]}
              className={cn(styles.stack, isFetching && !!items && styles.busy)}
              aria-busy={isFetching}
            >
              {!items ? (
                <Skeleton lines={6} />
              ) : items.length === 0 ? (
                <EmptyState icon={PhoneCall} title={EMPTY_TEXT[tab]}>
                  {divisionId
                    ? 'Pick All divisions to see every follow-up.'
                    : tab === 'to_call'
                      ? 'A follow-up appears here when a child is absent for several working days in a row.'
                      : undefined}
                </EmptyState>
              ) : (
                <Card padded={false} title={FOLLOWUP_LABELS[tab]}>
                  <div className={styles.switcher}>
                    <div className={styles.tableWide}>
                      <DataTable
                        caption={`Follow-ups: ${FOLLOWUP_LABELS[tab]}`}
                        columns={columns}
                        rows={items}
                        rowKey={(r) => r.id}
                        onRowClick={open}
                      />
                    </div>
                    <div className={styles.cardsNarrow}>
                      {items.map((r) => (
                        <div key={r.id} className={styles.itemCard}>
                          <div className={styles.itemHead}>
                            <span className={styles.cellName}>
                              <button
                                type="button"
                                className={styles.openLink}
                                onClick={() => open(r)}
                              >
                                {r.studentName}
                              </button>
                              <span className={styles.small}>{r.divisionLabel}</span>
                            </span>
                            <span className={styles.cellStack}>
                              <FollowupLevelBadge followup={r} />
                              {r.escalated && <Badge tone="danger">Escalated</Badge>}
                            </span>
                          </div>
                          <span
                            className={styles.note}
                          >{`Absent since ${r.sinceText}, ${r.days} ${r.days === 1 ? 'day' : 'days'} in a row`}</span>
                          {r.primary && (
                            <span
                              className={styles.note}
                            >{`${r.primary.name}, ${r.primary.mobile}`}</span>
                          )}
                          <span className={styles.small}>{`Owner: ${r.ownerName ?? '-'}`}</span>
                          {r.lastNote && (
                            <span className={styles.small}>{`Last note: ${r.lastNote}`}</span>
                          )}
                          <div className={styles.cardActions}>
                            <Button
                              size="sm"
                              variant={r.status === 'closed' ? 'secondary' : 'primary'}
                              onClick={() => open(r)}
                            >
                              {r.status === 'closed' ? 'View' : 'Log call'}
                              <span className="sr-only">{` for ${r.studentName}`}</span>
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </Card>
              )}
            </div>
          </div>
        )}
      </QueryState>
      {live && (
        <FollowupDrawer
          key={live.id}
          schoolId={schoolId}
          followup={live}
          onChanged={setSnapshot}
          onClose={close}
        />
      )}
    </div>
  );
}
