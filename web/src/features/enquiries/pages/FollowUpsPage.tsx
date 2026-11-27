import { PhoneCall } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { FollowUpGroupDto, FollowUpRowDto } from '@/api/dto/enquiries';
import { useGetFollowUpsQuery } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Checkbox, DataTable, EmptyState, PageHeader, type Column } from '@/components/ui';
import { ENQUIRY_STAGE_LABELS } from '@/domain/admissions';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { formatDate, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { DueText } from '../parts/EnquiryBadges';
import { ReassignModal } from '../parts/ReassignModal';
import styles from '../enquiries.module.css';

/** Flow 10, screen 6: who is waiting for a call back, by owner, and a way to move work to someone else. */
export function FollowUpsPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Follow-ups');
  const { data, isLoading, isFetching, error, refetch } = useGetFollowUpsQuery(schoolId);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reassigning, setReassigning] = useState(false);
  const base = `/schools/${schoolId}/admissions`;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleGroup = (g: FollowUpGroupDto, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      g.items.forEach((i) => (on ? next.add(i.id) : next.delete(i.id)));
      return next;
    });

  const reassignDisabled = !data?.can.reassign || selected.size === 0;
  const reassignReason = !data?.can.reassign ? (data?.reassignReason ?? data?.readOnlyReason ?? 'Your role cannot reassign enquiries.') : selected.size === 0 ? 'Select at least one enquiry first.' : undefined;

  const columns: Column<FollowUpRowDto>[] = [
    {
      key: 'select',
      header: 'Select',
      width: '64px',
      cell: (r) => (
        <Checkbox
          label={<span className="sr-only">Select {r.childName}</span>}
          checked={selected.has(r.id)}
          disabled={!data?.can.reassign}
          onChange={() => toggle(r.id)}
        />
      ),
    },
    { key: 'enquiry', header: 'Enquiry', cell: (r) => r.number },
    {
      key: 'child',
      header: 'Child',
      cell: (r) => (
        <span className={styles.docName}>
          <Link to={`${base}/enquiries/${r.id}`}>
            <strong>{r.childName}</strong>
          </Link>
          <span className={styles.docMeta}>{ENQUIRY_STAGE_LABELS[r.stage]}</span>
        </span>
      ),
    },
    { key: 'class', header: 'Class', cell: (r) => r.classLabel ?? 'Not chosen' },
    { key: 'parent', header: 'Parent', cell: (r) => r.parentName },
    { key: 'mobile', header: 'Mobile', cell: (r) => formatMobile(r.mobile) },
    { key: 'due', header: 'Due date', cell: (r) => formatDate(r.nextFollowUp) },
    { key: 'late', header: 'Status', cell: (r) => <DueText due={r.due} days={r.overdueDays} /> },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Follow-ups"
        subtitle={data ? `${data.schoolName} · ${data.scope === 'own' ? 'Your enquiries' : 'All owners'}` : undefined}
        breadcrumb={[
          ...(isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Enquiries', to: `${base}/enquiries` },
          { label: 'Follow-ups' },
        ]}
        actions={
          data && (
            <Button onClick={() => setReassigning(true)} disabled={reassignDisabled} title={reassignReason}>
              Reassign{selected.size > 0 ? ` (${selected.size})` : ''}
            </Button>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.can.reassign && !data.readOnlyReason && data.reassignReason && <Alert tone="info">{data.reassignReason}</Alert>}
            <div className={styles.statGrid3}>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.dueToday}</span>
                <span className={styles.statLabel}>Due today</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.overdue}</span>
                <span className={styles.statLabel}>Overdue</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statNumber}>{data.counts.overdueMore}</span>
                <span className={styles.statLabel}>Overdue more than {data.escalationDays} days</span>
              </div>
            </div>

            <div className={styles.stack} aria-busy={isFetching}>
              {data.groups.length === 0 ? (
                <Card>
                  <EmptyState icon={PhoneCall} title="No follow-ups due. Good work.">
                    Nobody is waiting for a call back today.
                  </EmptyState>
                </Card>
              ) : (
                data.groups.map((g) => {
                  const allOn = g.items.every((i) => selected.has(i.id));
                  return (
                    <Card
                      key={g.ownerStaffId}
                      title={`${g.ownerName} (${g.items.length})`}
                      actions={
                        data.can.reassign ? (
                          <Checkbox label="Select all" checked={allOn} onChange={(e) => toggleGroup(g, e.target.checked)} />
                        ) : undefined
                      }
                    >
                      <div className={styles.wideTableOnly}>
                        <DataTable caption={`Follow-ups of ${g.ownerName}`} columns={columns} rows={g.items} rowKey={(r) => r.id} />
                      </div>
                      <div className={styles.wideCardsOnly}>
                        {g.items.map((r) => (
                          <div key={r.id} className={styles.itemCard}>
                            <div className={styles.itemHead}>
                              <span className={styles.docName}>
                                <Link to={`${base}/enquiries/${r.id}`}>
                                  <strong>{r.childName}</strong>
                                </Link>
                                <span className={styles.docMeta}>
                                  {r.number} · {ENQUIRY_STAGE_LABELS[r.stage]}
                                </span>
                              </span>
                              <Checkbox
                                label={<span className="sr-only">Select {r.childName}</span>}
                                checked={selected.has(r.id)}
                                disabled={!data.can.reassign}
                                onChange={() => toggle(r.id)}
                              />
                            </div>
                            <span className={styles.docMeta}>
                              {r.classLabel ?? 'Class not chosen'} · {r.parentName} · {formatMobile(r.mobile)}
                            </span>
                            <span className={styles.inline}>
                              <span className={styles.docMeta}>Due {formatDate(r.nextFollowUp)}</span>
                              <DueText due={r.due} days={r.overdueDays} />
                            </span>
                          </div>
                        ))}
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </>
        )}
      </QueryState>
      {reassigning && data && (
        <ReassignModal schoolId={schoolId} enquiryIds={[...selected]} owners={data.owners} onDone={() => setSelected(new Set())} onClose={() => setReassigning(false)} />
      )}
    </div>
  );
}
