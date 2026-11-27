import { FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { StructureCardDto, StructuresDto } from '@/api/dto/fees';
import { useGetStructuresQuery, useSubmitStructureMutation } from '@/api/endpoints/fees';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, EmptyState, PageHeader, Select, useToast } from '@/components/ui';
import { formatDateTime, formatPaise } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { CopyYearModal } from '../parts/CopyYearModal';
import { FRC_REASON, FrcBadge, StructureStatusBadge } from '../parts/StructureBits';
import styles from '../fees.module.css';

const yearLabel = (y: { name: string; status: string }): string => `${y.name} (${y.status === 'current' ? 'Current' : y.status === 'upcoming' ? 'Upcoming' : 'Closed'})`;

/** Flow 11, screen 10: what every class pays this year, what is approved, what is waiting, and what has no structure. */
export function FeeStructuresPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Fee structures');
  const [yearId, setYearId] = useState('');
  const { data, isLoading, error, refetch } = useGetStructuresQuery({ schoolId, yearId });
  const [copying, setCopying] = useState(false);
  const year = data?.year;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Fee structures"
        subtitle={data ? `${data.schoolName}${year ? ` · ${year.name}` : ''}` : undefined}
        breadcrumb={isTrust ? [{ label: 'Trust' }, { label: 'Fee structures', to: '/trust/fees' }, { label: data?.schoolName ?? 'School' }] : undefined}
        actions={
          data && (
            <div className={styles.pageActions}>
              <ButtonLink variant="ghost" to={isTrust ? '/trust/fees/heads' : `/schools/${schoolId}/fees/heads`}>
                Fee heads
              </ButtonLink>
              {data.can.copy && data.copyFrom && (
                <Button variant="secondary" onClick={() => setCopying(true)}>
                  {`Copy ${data.copyFrom.yearName} + 8%`}
                </Button>
              )}
              {data.can.create && (
                <ButtonLink to={`/schools/${schoolId}/fees/structures/new${year ? `?yearId=${year.id}` : ''}`}>New structure</ButtonLink>
              )}
            </div>
          )
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {data.years.length > 1 && (
              <div style={{ maxWidth: 'var(--size-modal-sm)' }}>
                <Select label="Academic year" value={year?.id ?? ''} onChange={(e) => setYearId(e.target.value)} options={data.years.map((y) => ({ value: y.id, label: yearLabel(y) }))} />
              </div>
            )}
            {year && data.missing.length > 0 && data.year?.status !== 'closed' && (
              <Alert tone="warning">{`No structure yet for ${data.missing.join(', ')} in ${year.name}. Those students can't be billed.`}</Alert>
            )}
            {!year ? (
              <Card>
                <EmptyState icon={FileText} title="No academic year yet" actions={<ButtonLink variant="secondary" to={`/schools/${schoolId}/years`}>Open academic years</ButtonLink>}>
                  Create the academic year first. Fee structures belong to a year.
                </EmptyState>
              </Card>
            ) : data.structures.length === 0 ? (
              <Card>
                <EmptyState
                  icon={FileText}
                  title={`No fee structure for ${year.name} yet`}
                  actions={
                    <>
                      {data.can.copy && data.copyFrom && (
                        <Button variant="secondary" onClick={() => setCopying(true)}>
                          {`Copy ${data.copyFrom.yearName} + 8%`}
                        </Button>
                      )}
                      {data.can.create && <ButtonLink to={`/schools/${schoolId}/fees/structures/new?yearId=${year.id}`}>New structure</ButtonLink>}
                    </>
                  }
                >
                  A structure is the price list of one or more classes: the heads, amounts, instalments and the FRC limit.
                </EmptyState>
              </Card>
            ) : (
              <div className={styles.cards}>
                {data.structures.map((s) => (
                  <StructureCard key={s.id} s={s} schoolId={schoolId} />
                ))}
              </div>
            )}
          </>
        )}
      </QueryState>
      {copying && data?.copyFrom && year && <CopyYearModal schoolId={schoolId} from={data.copyFrom} toYearId={year.id} onClose={() => setCopying(false)} />}
    </div>
  );
}

function StructureCard({ s, schoolId }: { s: StructureCardDto; schoolId: string }) {
  const toast = useToast();
  const [submit, { isLoading }] = useSubmitStructureMutation();
  const base = `/schools/${schoolId}/fees/structures/${s.id}`;
  const waiting = s.status === 'Principal review' ? 'Waiting for Principal' : s.status === 'Trustee approval' ? 'Waiting for Trustee' : null;
  const send = async () => {
    try {
      const r = await submit({ schoolId, structureId: s.id }).unwrap();
      toast(r.role === 'principal' ? 'Sent to the Principal for review' : 'Sent to the Trustee for approval');
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  return (
    <article className={styles.structCard} aria-label={s.name}>
      <div className={styles.structHead}>
        <div className={styles.stackTight}>
          <h2 className={styles.structTitle}>{s.name}</h2>
          <span className={styles.small}>{s.classes.map((c) => c.label).join(', ')}</span>
        </div>
        <span className={styles.inline}>
          <StructureStatusBadge status={s.status} />
          {s.locked && <Badge tone="neutral">Locked</Badge>}
        </span>
      </div>
      {waiting && <p className={styles.muted}>{waiting}</p>}
      {s.status === 'Returned' && s.returnNote && <Alert tone="warning">{s.returnNote}</Alert>}
      <ul className={styles.chipList} aria-label="Instalments">
        {s.instalments.map((i) => (
          <li key={i.no}>
            <Badge tone="neutral">{i.label}</Badge>
          </li>
        ))}
      </ul>
      <dl className={styles.totals}>
        <div>
          <dt>Annual fee (compulsory)</dt>
          <dd>{formatPaise(s.compulsory)}</dd>
        </div>
        <div>
          <dt>One-time (new students only)</dt>
          <dd>{s.oneTimeHeads.length > 0 ? formatPaise(s.oneTime) : '-'}</dd>
        </div>
      </dl>
      {s.oneTimeHeads.length > 0 && <span className={styles.small}>{s.oneTimeHeads.join(', ')}: new students only</span>}
      <div className={styles.inline}>
        <FrcBadge frc={s.frc} />
        {s.billing !== null && <span className={styles.small}>{`Billing ${s.billing} students`}</span>}
      </div>
      {s.recent.length > 0 && (
        <ul className={styles.recent}>
          {s.recent.slice(0, 3).map((e, i) => (
            <li key={i}>
              {e.text} · {e.by}, {formatDateTime(e.at)}
            </li>
          ))}
        </ul>
      )}
      <Link to={`${base}#history`}>Full history</Link>
      <div className={styles.cardActions}>
        {s.can.edit && (
          <ButtonLink size="sm" variant="secondary" to={`${base}/edit`}>
            Edit
          </ButtonLink>
        )}
        {s.can.submit && (
          <Button size="sm" loading={isLoading} disabled={!!s.submitReason} title={s.submitReason ?? undefined} onClick={() => void send()}>
            Submit for review
          </Button>
        )}
        <ButtonLink size="sm" variant="secondary" to={base}>
          Open
        </ButtonLink>
        {s.can.revise && (
          <ButtonLink size="sm" variant="secondary" to={`${base}/revision`}>
            Create revision
          </ButtonLink>
        )}
      </div>
      {s.can.submit && s.submitReason && <span className={styles.small}>{s.submitReason === FRC_REASON ? FRC_REASON : s.submitReason}</span>}
    </article>
  );
}

export type { StructuresDto };
