import { ListOrdered } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { WaitlistClassDto, WaitlistDto, WaitlistRowDto } from '@/api/dto/admissions';
import { useGetWaitlistQuery, useOfferWaitlistSeatMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, ButtonLink, Card, DataTable, EmptyState, Modal, PageHeader, Tabs, TextArea, useToast, type Column } from '@/components/ui';
import { DAY_MS, QUOTA_LABELS, REASON_MIN } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { QuotaBadge } from '../parts/AdmissionBadges';
import { OfferLetterPreview, OfferTermsFields, parseTerms, termsFormOf } from '../parts/OfferTerms';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../admissions.module.css';

const OUT_OF_ORDER = 'Write why this child is offered before position 1.';

/** Flow 10, screen 14: children waiting for a seat, by class. Offer a freed seat to position 1, or to another child with a written reason. */
export function WaitlistPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Waitlist');
  const [params, setParams] = useSearchParams();
  const classKey = params.get('classKey') ?? undefined;
  const { data, isLoading, error, refetch } = useGetWaitlistQuery({ schoolId, classKey });
  const [offerFor, setOfferFor] = useState<WaitlistRowDto | null>(null);

  const current: WaitlistClassDto | undefined = data?.classes.find((c) => c.classKey === data.classKey);
  const offReason = (c: WaitlistClassDto | undefined): string | undefined => {
    if (!data) return undefined;
    if (!data.can.offer) return data.readOnlyReason ?? 'Only the Principal offers a seat.';
    if (c && c.free <= 0) return `No seat is free in ${c.classLabel}.`;
    return undefined;
  };
  const why = offReason(current);

  const columns: Column<WaitlistRowDto>[] = [
    { key: 'pos', header: 'Position', cell: (r) => <Badge tone={r.position === 1 ? 'accent' : 'neutral'} className={styles.positionBadge}>{`Position ${r.position}`}</Badge> },
    {
      key: 'child',
      header: 'Child',
      cell: (r) => (
        <span className={styles.docName}>
          <strong>{r.name}</strong>
          <span className={styles.docMeta}>{r.mobile}</span>
        </span>
      ),
    },
    {
      key: 'app',
      header: 'Application',
      cell: (r) => (
        <span className={styles.inline}>
          <Link to={`/schools/${schoolId}/admissions/applications/${r.id}`}>{r.number}</Link>
          <QuotaBadge quota={r.quota} />
        </span>
      ),
    },
    { key: 'since', header: 'Waitlisted on', cell: (r) => formatDate(r.since) },
    { key: 'reason', header: 'Reason', cell: (r) => <span className={styles.docMeta}>{r.reason}</span> },
    {
      key: 'act',
      header: 'Action',
      align: 'right',
      cell: (r) => (
        <Button size="sm" variant={r.position === 1 ? 'primary' : 'secondary'} disabled={!!why} title={why} onClick={() => setOfferFor(r)}>
          Offer seat
        </Button>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <PageHeader
        title="Waitlist"
        subtitle={data ? `${data.schoolName}${data.year ? ` · Admissions for ${data.year.name}` : ''}` : undefined}
        breadcrumb={[...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []), { label: 'Applications', to: `/schools/${schoolId}/admissions/applications` }, { label: 'Waitlist' }]}
        actions={
          <ButtonLink to={`/schools/${schoolId}/admissions/applications`} variant="secondary">
            Back to applications
          </ButtonLink>
        }
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {data.classes.length === 0 ? (
              <Card>
                <EmptyState icon={ListOrdered} title="Nobody is waiting." actions={<ButtonLink to={`/schools/${schoolId}/admissions/applications`} variant="secondary">Open applications</ButtonLink>}>
                  When a class is full, the Principal can waitlist a child. They appear here in the order they were waitlisted.
                </EmptyState>
              </Card>
            ) : (
              <>
                <div className={styles.tabsWrap}>
                  <Tabs
                    label="Waitlist by class"
                    items={data.classes.map((c) => ({ id: c.classKey, label: c.classLabel, count: c.waiting }))}
                    value={data.classKey ?? ''}
                    onChange={(id) => setParams({ classKey: id })}
                  />
                </div>
                {current?.seatFree && (
                  <Alert tone="success" title={`A seat is free in ${current.classLabel}.`}>
                    {current.free} {current.free === 1 ? 'seat is' : 'seats are'} free and {current.waiting} {current.waiting === 1 ? 'child waits' : 'children wait'}. Offer it to position 1, or to another child with a written reason.
                  </Alert>
                )}
                {current && !current.seatFree && <Alert tone="info">No seat is free in {current.classLabel} now. Offer seat turns on when a seat is released.</Alert>}
                <Card padded={false}>
                  <DataTable caption={`Waitlist for ${current?.classLabel ?? 'the class'}`} columns={columns} rows={data.items} rowKey={(r) => r.id} empty={<EmptyState title="Nobody is waiting in this class." />} />
                </Card>
              </>
            )}
          </>
        )}
      </QueryState>
      {data && offerFor && <OfferSeatModal data={data} row={offerFor} schoolId={schoolId} onClose={() => setOfferFor(null)} />}
    </div>
  );
}

function OfferSeatModal({ data, row, schoolId, onClose }: { data: WaitlistDto; row: WaitlistRowDto; schoolId: string; onClose: () => void }) {
  const toast = useToast();
  const [offer, { isLoading }] = useOfferWaitlistSeatMutation();
  const cls = data.classes.find((c) => c.classKey === data.classKey);
  const rte = row.quota === 'rte';
  const outOfOrder = row.position > 1;
  const [terms, setTerms] = useState(termsFormOf(data.defaults));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const days = Number(terms.days);
  const validUntil = istDay(Date.now() + (Number.isFinite(days) && days > 0 ? days : 0) * DAY_MS);

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    const parsed = parseTerms(terms, rte);
    Object.assign(next, parsed.errors);
    if (outOfOrder && note.trim().length < REASON_MIN) next.note = OUT_OF_ORDER;
    if (Object.keys(next).length > 0 || !parsed.terms) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await offer({ schoolId, applicationId: row.id, body: { ...parsed.terms, ...(outOfOrder ? { note: note.trim() } : {}) } }).unwrap();
      toast(r.stage === 'awaiting_trustee' ? 'Sent to Trustee for approval.' : 'Offer sent to the parent on WhatsApp and SMS.');
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="md"
      title="Offer seat"
      description={`${row.name} · ${cls?.classLabel ?? ''} · ${row.number} · ${QUOTA_LABELS[row.quota]}`}
      locked={isLoading}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button loading={isLoading} onClick={() => void submit()}>
            Send offer
          </Button>
        </>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {outOfOrder && (
          <div className={styles.stack}>
            <Alert tone="warning">
              {row.name} is at position {row.position}. {OUT_OF_ORDER}
            </Alert>
            <TextArea label="Why is this child offered before position 1" required value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} helper="The note is kept with the offer and in the school's event log." />
          </div>
        )}
        <OfferTermsFields value={terms} onChange={setTerms} errors={errors} rte={rte} />
        <OfferLetterPreview
          language={terms.language}
          facts={{ school: data.schoolName, child: row.name, classLabel: cls?.classLabel ?? '', year: data.year?.name ?? '', amount: rte ? 0 : Number(terms.amount) || 0, validUntil, link: `${window.location.origin}/admission/offer/(link sent with the message)` }}
        />
      </div>
    </Modal>
  );
}
