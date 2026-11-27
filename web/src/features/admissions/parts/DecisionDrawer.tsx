import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { ApplicationDto, DecisionRequest } from '@/api/dto/admissions';
import { useDecideApplicationMutation } from '@/api/endpoints/admissions';
import { Alert, Badge, Button, Drawer, KeyValueList, Radio, RadioGroup, TextArea, useToast } from '@/components/ui';
import { DAY_MS, QUOTA_LABELS, REASON_MIN, type DecisionKind } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { STUDENT_GENDER_LABELS } from '@/domain/students';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import { OfferLetterPreview, OfferTermsFields, parseTerms, termsFormOf } from './OfferTerms';
import styles from '../admissions.module.css';

/** The link a parent gets, shown in the letter preview. */
export const absoluteLink = (path: string): string => `${window.location.origin}${path}`;

interface Props {
  app: ApplicationDto;
  schoolId: string;
  open: boolean;
  onClose: () => void;
}

/** Screen 11: the Principal (or, for management quota, the Trustee) decides with the child, papers, interaction and seats in front. */
export function DecisionDrawer({ app, schoolId, open, onClose }: Props) {
  if (!open) return null;
  return <DecisionPanel app={app} schoolId={schoolId} onClose={onClose} />;
}

function DecisionPanel({ app, schoolId, onClose }: Omit<Props, 'open'>) {
  const toast = useToast();
  const [decide, { isLoading }] = useDecideApplicationMutation();
  const panel = app.decision;
  const trustee = panel.stepFor === 'trustee';
  const rte = app.quota === 'rte';

  const [kind, setKind] = useState<DecisionKind>(panel.approveBlockedReason ? 'waitlist' : 'approve');
  const [note, setNote] = useState('');
  const [terms, setTerms] = useState(termsFormOf(panel.defaults));
  const [relaxation, setRelaxation] = useState<'' | 'granted' | 'refused'>('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const days = Number(terms.days);
  const validUntil = istDay(Date.now() + (Number.isFinite(days) && days > 0 ? days : 0) * DAY_MS);
  const approvingAsPrincipal = kind === 'approve' && !trustee;
  const needsNote = kind !== 'approve';

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    let body: DecisionRequest = { kind };
    if (kind === 'approve' && !trustee) {
      const parsed = parseTerms(terms, rte);
      Object.assign(next, parsed.errors);
      if (parsed.terms) body = { ...body, offer: parsed.terms };
    }
    if (needsNote) {
      if (note.trim().length < REASON_MIN) next.note = `Write why this ${kind === 'reject' ? 'application is rejected' : 'child is waitlisted'} (at least ${REASON_MIN} characters)`;
      else body = { ...body, note: note.trim() };
    }
    if (panel.relaxationPending) {
      if (kind === 'approve' && relaxation === '') next.relaxation = 'Decide the age relaxation request first';
      else if (relaxation !== '') body = { ...body, relaxation };
    }
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const result = await decide({ schoolId, applicationId: app.id, body }).unwrap();
      if (result.stage === 'awaiting_trustee') toast('Sent to Trustee for approval.');
      else if (result.stage === 'offer_sent') toast('Offer sent to the parent on WhatsApp and SMS.');
      else if (result.stage === 'waitlisted') toast(`${app.child.name} is on the waitlist.`);
      else toast(`${app.child.name}'s application is rejected.`);
      onClose();
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const s = app.seat;
  const interaction = app.interaction.record;
  const lastPrincipal = app.decisions.filter((d) => d.by === 'principal').at(-1);
  const primaryLabel = kind === 'approve' ? 'Approve and send offer' : kind === 'waitlist' ? 'Waitlist' : 'Reject';

  return (
    <Drawer
      open
      onClose={onClose}
      size="lg"
      title="Decision"
      subtitle={`${app.child.name} · ${app.child.classLabel} · ${app.number}`}
      locked={isLoading}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={kind === 'reject' ? 'danger' : 'primary'} loading={isLoading} onClick={() => void submit()} disabled={kind === 'approve' && !!panel.approveBlockedReason}>
            {primaryLabel}
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        {trustee && (
          <Alert tone="info" title="Management quota">
            The Principal approved this child{lastPrincipal?.note ? `: ${lastPrincipal.note}` : '.'} The offer is sent when you approve.
          </Alert>
        )}
        {!trustee && app.quota === 'management' && <Alert tone="info">Management quota: after you approve, the Trustee approves before the offer is sent.</Alert>}

        <KeyValueList
          items={[
            { label: 'Child', value: `${app.child.name} (${STUDENT_GENDER_LABELS[app.child.gender]})` },
            { label: 'Class', value: app.child.classLabel },
            { label: 'Quota', value: QUOTA_LABELS[app.quota] },
            { label: 'Age', value: app.age.line },
            { label: 'Papers', value: `${app.docsSummary.verified} of ${app.docsSummary.mandatory} required verified` },
            {
              label: 'Interaction',
              value: interaction?.result ? `${interaction.result}${interaction.remarks ? `. ${interaction.remarks}` : ''}` : app.interaction.applies ? 'Not recorded' : 'Not held',
            },
            {
              label: `Seat in ${s.classLabel}`,
              value: app.noSeat ? <Badge tone="danger">No seat</Badge> : <Badge tone="success">{`${s.free} free`}</Badge>,
            },
            ...(app.quota === 'rte' ? [{ label: 'RTE reserved seats free', value: `${s.rteReservedFree} of ${s.rteReserved}` }] : []),
          ]}
        />

        {panel.relaxationPending && app.ageRelaxation && (
          <div className={styles.stack}>
            <Alert tone="warning" title="Age relaxation asked">
              {app.age.belowMessage ?? app.age.line} Reason given: {app.ageRelaxation.reason}
            </Alert>
            <RadioGroup legend="Age relaxation" inline error={errors.relaxation}>
              <Radio name="relaxation" label="Grant" checked={relaxation === 'granted'} onChange={() => setRelaxation('granted')} />
              <Radio name="relaxation" label="Refuse" checked={relaxation === 'refused'} onChange={() => setRelaxation('refused')} />
            </RadioGroup>
          </div>
        )}

        <RadioGroup legend="Decision">
          <Radio
            name="decision"
            label="Approve"
            checked={kind === 'approve'}
            onChange={() => setKind('approve')}
            disabled={!!panel.approveBlockedReason}
            helper={panel.approveBlockedReason ?? (trustee ? 'The offer goes to the parent on the terms the Principal set.' : 'Sends the offer letter to the parent.')}
          />
          {!trustee && <Radio name="decision" label="Waitlist" checked={kind === 'waitlist'} onChange={() => setKind('waitlist')} helper="Keeps the child in line for a free seat. A reason is needed." />}
          <Radio name="decision" label="Reject" checked={kind === 'reject'} onChange={() => setKind('reject')} helper="Closes the application. A reason is needed." />
        </RadioGroup>

        {needsNote && (
          <TextArea label="Reason" required value={note} onChange={(e) => setNote(e.target.value)} error={errors.note} helper={kind === 'reject' ? 'The reason is kept with the application.' : 'The reason is kept on the waitlist.'} />
        )}

        {approvingAsPrincipal && (
          <div className={styles.stack}>
            <h3 className={styles.letterTitle}>Offer letter</h3>
            <OfferTermsFields value={terms} onChange={setTerms} errors={errors} rte={rte} amountFrom={panel.admissionFee ? `Admission fee of the fee structure ${panel.admissionFee.structureName}. Change it there.` : undefined} />
            <OfferLetterPreview
              language={terms.language}
              facts={{ school: app.schoolName, child: app.child.name, classLabel: app.child.classLabel, year: app.yearName, amount: rte ? 0 : Number(terms.amount) || 0, validUntil, link: absoluteLink(app.links.offer) }}
            />
          </div>
        )}
      </div>
    </Drawer>
  );
}
