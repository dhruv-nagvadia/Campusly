import { CalendarPlus, Send, UserCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { errorMessage } from '@/api/dto/common';
import type { EnquiryDetailDto, VisitDto } from '@/api/dto/enquiries';
import { useGetEnquiryQuery, useSaveFollowUpMutation, useSendRegistrationLinkMutation, useSetVisitStatusMutation } from '@/api/endpoints/enquiries';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Avatar, Badge, Button, ButtonLink, Card, KeyValueList, PageHeader, Select, TextArea, TextField, useToast, type KeyValueItem } from '@/components/ui';
import { ENQUIRY_STAGE_LABELS, MANUAL_ENQUIRY_STAGES, VISIT_STATUS_LABELS, type EnquiryStage, type VisitStatus } from '@/domain/admissions';
import { ENQUIRY_NOTE_MAX, FOLLOW_UP_PAST, FOLLOW_UP_REQUIRED, REGISTERED_BY_REGISTRATION, isClosedEnquiryStage, slotLabel } from '@/domain/enquiries';
import { STUDENT_GENDER_LABELS, type StudentGender } from '@/domain/students';
import { addDaysIso } from '@/domain/academic';
import { resolverFor } from '@/features/schools/resolver';
import { useSchoolArea } from '@/features/staff/useSchoolArea';
import { applyFieldErrors } from '@/lib/forms';
import { formatDate, formatDateTime, formatMobile } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { followUpSchema } from '@/lib/validationEnquiries';
import { BookVisitModal } from '../parts/BookVisitModal';
import { DueText, StageBadge } from '../parts/EnquiryBadges';
import { LostModal } from '../parts/LostModal';
import styles from '../enquiries.module.css';

interface FollowUpValues {
  note: string;
  stage: string;
  nextFollowUp: string;
}

const VISIT_TONES: Record<VisitStatus, 'info' | 'success' | 'warning' | 'neutral'> = { booked: 'info', visited: 'success', no_show: 'warning', cancelled: 'neutral' };

/** Flow 10, screen 3: the whole story of one enquiry, and the way to move it forward. */
export function EnquiryDetailPage() {
  const { schoolId, isTrust } = useSchoolArea();
  const { enquiryId = '' } = useParams();
  const { data, isLoading, error, refetch } = useGetEnquiryQuery({ schoolId, enquiryId });
  useDocumentTitle(data ? data.childName : 'Enquiry');
  const [booking, setBooking] = useState(false);
  const [losing, setLosing] = useState(false);
  const listPath = `/schools/${schoolId}/admissions/enquiries`;

  return (
    <div className={styles.page}>
      <PageHeader
        title={data?.childName ?? 'Enquiry'}
        subtitle={data ? `${data.classLabel ? `Wants ${data.classLabel}` : 'Class not chosen'} · ${data.number}` : undefined}
        breadcrumb={[
          ...(isTrust && data ? [{ label: 'Schools', to: '/schools' }, { label: data.schoolName, to: `/schools/${schoolId}` }] : []),
          { label: 'Enquiries', to: listPath },
          { label: data?.childName ?? 'Enquiry' },
        ]}
        actions={data && <HeaderActions enquiry={data} schoolId={schoolId} onBook={() => setBooking(true)} onLost={() => setLosing(true)} />}
      />
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
        {data && <Body enquiry={data} schoolId={schoolId} />}
      </QueryState>
      {booking && data && <BookVisitModal schoolId={schoolId} enquiry={data} onClose={() => setBooking(false)} />}
      {losing && data && <LostModal schoolId={schoolId} enquiry={data} onClose={() => setLosing(false)} />}
    </div>
  );
}

function HeaderActions({ enquiry, schoolId, onBook, onLost }: { enquiry: EnquiryDetailDto; schoolId: string; onBook: () => void; onLost: () => void }) {
  const toast = useToast();
  const [sendLink, { isLoading: sending }] = useSendRegistrationLinkMutation();
  const closed = isClosedEnquiryStage(enquiry.stage);
  if (closed && !enquiry.application) return null;

  const send = async () => {
    try {
      const result = await sendLink({ schoolId, enquiryId: enquiry.id }).unwrap();
      toast(result.message);
    } catch (e) {
      toast(errorMessage(e));
    }
  };

  return (
    <div className={styles.pageActions}>
      {!closed && (
        <Button
          variant="secondary"
          iconLeft={<Send size={16} aria-hidden="true" />}
          onClick={() => void send()}
          loading={sending}
          disabled={!enquiry.can.register}
          title={enquiry.can.register ? undefined : (enquiry.registerReason ?? enquiry.readOnlyReason ?? undefined)}
        >
          Send registration link
        </Button>
      )}
      {!closed && (
        <>
          <Button variant="secondary" iconLeft={<XCircle size={16} aria-hidden="true" />} onClick={onLost} disabled={!enquiry.can.edit} title={enquiry.can.edit ? undefined : (enquiry.readOnlyReason ?? undefined)}>
            Mark lost
          </Button>
          <Button variant="secondary" iconLeft={<CalendarPlus size={16} aria-hidden="true" />} onClick={onBook} disabled={!enquiry.can.edit} title={enquiry.can.edit ? undefined : (enquiry.readOnlyReason ?? undefined)}>
            Book visit
          </Button>
        </>
      )}
      {!closed && enquiry.registerPath && (enquiry.can.register ? (
        <ButtonLink to={enquiry.registerPath} iconLeft={<UserCheck size={16} aria-hidden="true" />}>
          Register this child
        </ButtonLink>
      ) : (
        <Button iconLeft={<UserCheck size={16} aria-hidden="true" />} disabled title={enquiry.registerReason ?? enquiry.readOnlyReason ?? undefined}>
          Register this child
        </Button>
      ))}
      {enquiry.stage === 'registered' && enquiry.application && <ButtonLink to={enquiry.application.path}>Open application {enquiry.application.number}</ButtonLink>}
    </div>
  );
}

function Body({ enquiry, schoolId }: { enquiry: EnquiryDetailDto; schoolId: string }) {
  const closed = isClosedEnquiryStage(enquiry.stage);
  const details: KeyValueItem[] = [
    { label: 'Child', value: enquiry.childName },
    { label: 'Gender', value: enquiry.gender ? (STUDENT_GENDER_LABELS[enquiry.gender as StudentGender] ?? enquiry.gender) : 'Not given' },
    { label: 'Date of birth', value: enquiry.dob ? formatDate(enquiry.dob) : 'Not given' },
    { label: 'Class wanted', value: enquiry.classLabel ?? 'Not chosen' },
    { label: 'Parent', value: enquiry.parentName },
    { label: 'Mobile', value: formatMobile(enquiry.mobile) },
    { label: 'Source', value: enquiry.referredBy ? `${enquiry.source}, by ${enquiry.referredBy}` : enquiry.source },
    { label: 'Channel', value: enquiry.channel },
    ...(enquiry.linkTag ? [{ label: 'Link tag', value: enquiry.linkTag }] : []),
    { label: 'Created', value: `${formatDateTime(enquiry.createdAt)} by ${enquiry.createdBy}` },
  ];
  if (enquiry.note) details.push({ label: 'Note', value: enquiry.note });

  return (
    <>
      <div className={styles.headLine}>
        <StageBadge stage={enquiry.stage} />
        <span className={styles.inline}>
          <Avatar name={enquiry.ownerName} size="sm" />
          <span className={styles.muted}>Owner: {enquiry.ownerName}</span>
        </span>
        {!closed && <DueText due={enquiry.due} days={enquiry.overdueDays} />}
        {!closed && enquiry.nextFollowUp && enquiry.due === 'later' && <span className={styles.muted}>Next follow-up {formatDate(enquiry.nextFollowUp)}</span>}
      </div>

      {enquiry.readOnlyReason && <Alert tone="info">{enquiry.readOnlyReason}</Alert>}
      {enquiry.stage === 'lost' && (
        <Alert tone="warning" title="This enquiry is lost">
          {enquiry.lostReason}
          {enquiry.lostNote ? `: ${enquiry.lostNote}` : ''}. It is read only. If the parent comes back, add a new enquiry.
        </Alert>
      )}
      {enquiry.stage === 'registered' && (
        <Alert tone="success" title="Registered">
          This child is registered, so the enquiry is read only.{' '}
          {enquiry.application && <Link to={enquiry.application.path}>Open application {enquiry.application.number}</Link>}
        </Alert>
      )}

      <div className={styles.cols}>
        <div className={styles.stack}>
          <Card title="Details">
            <KeyValueList items={details} />
          </Card>
          <VisitsCard enquiry={enquiry} schoolId={schoolId} />
        </div>
        <div className={styles.stack}>
          {!closed && enquiry.can.edit && <FollowUpForm enquiry={enquiry} schoolId={schoolId} />}
          <Card title="Follow-up log">
            {enquiry.followUps.length === 0 ? (
              <p className={styles.muted}>Nothing has been written yet.</p>
            ) : (
              <ol className={styles.timeline}>
                {enquiry.followUps.map((f) => (
                  <li key={f.id} className={styles.timelineItem}>
                    <span className={styles.docMeta}>
                      {formatDateTime(f.at)} · {f.by}
                    </span>
                    <span>{f.note}</span>
                    {(f.stageTo || f.nextFollowUp) && (
                      <span className={styles.docMeta}>
                        {f.stageTo ? `Moved to ${ENQUIRY_STAGE_LABELS[f.stageTo]}. ` : ''}
                        {f.nextFollowUp ? `Next follow-up ${formatDate(f.nextFollowUp)}.` : ''}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function FollowUpForm({ enquiry, schoolId }: { enquiry: EnquiryDetailDto; schoolId: string }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveFollowUpMutation();
  const [formError, setFormError] = useState<string | null>(null);
  const defaults: FollowUpValues = {
    note: '',
    stage: enquiry.stage,
    nextFollowUp: enquiry.nextFollowUp && enquiry.nextFollowUp >= enquiry.today ? enquiry.nextFollowUp : addDaysIso(enquiry.today, 1),
  };
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<FollowUpValues>({
    resolver: resolverFor<FollowUpValues>(
      (v) => followUpSchema.safeParse(v),
      (v): Record<string, string> => (!v.nextFollowUp ? { nextFollowUp: FOLLOW_UP_REQUIRED } : v.nextFollowUp < enquiry.today ? { nextFollowUp: FOLLOW_UP_PAST } : {}),
    ),
    defaultValues: defaults,
  });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await save({
        schoolId,
        enquiryId: enquiry.id,
        body: { note: values.note, ...(values.stage !== enquiry.stage ? { stage: values.stage } : {}), nextFollowUp: values.nextFollowUp },
      }).unwrap();
      toast(result.message);
      reset({ note: '', stage: result.enquiry.stage, nextFollowUp: result.enquiry.nextFollowUp ?? defaults.nextFollowUp });
    } catch (e) {
      if (!applyFieldErrors<FollowUpValues>(e, (field, err) => setError(field, err))) setFormError(errorMessage(e));
    }
  });

  const stageOptions = [
    ...MANUAL_ENQUIRY_STAGES.map((s) => ({ value: s as string, label: ENQUIRY_STAGE_LABELS[s as EnquiryStage] })),
    { value: 'registered', label: `Registered (${REGISTERED_BY_REGISTRATION})`, disabled: true },
  ];

  return (
    <Card title="Add a follow-up">
      <form noValidate onSubmit={onSubmit} className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextArea {...register('note')} label="Note" required maxLength={ENQUIRY_NOTE_MAX} rows={3} helper="What was said on the call or visit." error={errors.note?.message} />
        <div className={styles.pair}>
          <Select {...register('stage')} label="Move to stage" options={stageOptions} helper="Registered is set only when registration is done." />
          <TextField {...register('nextFollowUp')} label="Next follow-up" type="date" required min={enquiry.today} error={errors.nextFollowUp?.message} />
        </div>
        <div className={styles.pageActions}>
          <Button type="submit" loading={isLoading}>
            Save follow-up
          </Button>
        </div>
      </form>
    </Card>
  );
}

function VisitsCard({ enquiry, schoolId }: { enquiry: EnquiryDetailDto; schoolId: string }) {
  const toast = useToast();
  const [setStatus, { isLoading, originalArgs }] = useSetVisitStatusMutation();
  const [error, setError] = useState<string | null>(null);
  const closed = isClosedEnquiryStage(enquiry.stage);

  const change = async (visit: VisitDto, status: 'visited' | 'no_show' | 'cancelled') => {
    setError(null);
    try {
      const result = await setStatus({ schoolId, enquiryId: enquiry.id, visitId: visit.id, body: { status } }).unwrap();
      toast(result.message);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Card title="Campus visits">
      {error && <Alert tone="danger">{error}</Alert>}
      {enquiry.visits.length === 0 ? (
        <p className={styles.muted}>No visit booked yet.</p>
      ) : (
        <div>
          {enquiry.visits.map((v) => (
            <div key={v.id} className={styles.visitRow}>
              <div className={styles.itemHead}>
                <span className={styles.docName}>
                  <strong>
                    {formatDate(v.date)} at {slotLabel(v.slot)}
                  </strong>
                  <span className={styles.docMeta}>Host: {v.hostName}</span>
                </span>
                <Badge tone={VISIT_TONES[v.status]}>{VISIT_STATUS_LABELS[v.status]}</Badge>
              </div>
              {v.note && <span className={styles.docMeta}>{v.note}</span>}
              {v.status === 'booked' && !closed && enquiry.can.edit && (
                <div className={styles.inline}>
                  <Button variant="secondary" onClick={() => void change(v, 'visited')} loading={isLoading && originalArgs?.visitId === v.id && originalArgs.body.status === 'visited'} disabled={isLoading}>
                    Mark visited
                  </Button>
                  <Button variant="ghost" onClick={() => void change(v, 'no_show')} disabled={isLoading}>
                    No show
                  </Button>
                  <Button variant="ghost" onClick={() => void change(v, 'cancelled')} disabled={isLoading}>
                    Cancel visit
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
