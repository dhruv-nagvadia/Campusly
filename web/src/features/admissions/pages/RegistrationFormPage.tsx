import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { errorCode, errorMessage } from '@/api/dto/common';
import type { AgeCheckDto, RegisterRequest, RegistrationCheckDto } from '@/api/dto/admissions';
import { useGetRegistrationOptionsQuery, useLazyCheckRegistrationQuery, useRegisterMutation } from '@/api/endpoints/admissions';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Card, Checkbox, EmptyState, Form, PageHeader, Radio, RadioGroup, Select, TextArea, TextField, useToast } from '@/components/ui';
import { payNeedsReference, QUOTA_LABELS, QUOTAS, REG_FEE_MODES, type Quota } from '@/domain/admissions';
import { istDay } from '@/domain/billing';
import { formatINR } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { registerSchema, REASON_TOO_SHORT, REFERENCE_NEEDED } from '@/lib/validationAdmissions';
import { realDate } from '@/lib/validationStudents';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import { AddressBlock, childBody, ChildFields, emptyRegistration, ExtrasFields, ParentFields, type RegistrationFormState } from '../parts/RegistrationFields';
import { useSchoolArea } from '../useSchoolArea';
import styles from '../admissions.module.css';

type FeeMode = (typeof REG_FEE_MODES)[number];

/** Flow 10, screen 7: register a child at the desk, prefilled from the enquiry, and record the registration fee. */
export function RegistrationFormPage() {
  const { schoolId, isTrust } = useSchoolArea();
  useDocumentTitle('Register this child');
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const enquiry = params.get('enquiry') ?? undefined;
  const options = useGetRegistrationOptionsQuery({ schoolId, enquiry });
  const [register, { isLoading: saving }] = useRegisterMutation();
  const [runCheck] = useLazyCheckRegistrationQuery();
  const today = istDay(Date.now());
  const data = options.data;

  const [form, setForm] = useState<RegistrationFormState>(emptyRegistration);
  const [seeded, setSeeded] = useState<string | null>(null);
  const [quota, setQuota] = useState<Quota>('general');
  const [relax, setRelax] = useState(false);
  const [relaxReason, setRelaxReason] = useState('');
  const [feeMode, setFeeMode] = useState<FeeMode>('UPI');
  const [feeRef, setFeeRef] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [check, setCheck] = useState<RegistrationCheckDto | null>(null);
  const set = (patch: Partial<RegistrationFormState>) => setForm((f) => ({ ...f, ...patch }));

  // Prefill once from the enquiry; without an enquiry just choose the first source.
  useEffect(() => {
    if (!data) return;
    const key = data.prefill?.enquiryId ?? 'none';
    if (seeded === key) return;
    setSeeded(key);
    const p = data.prefill;
    setForm((f) => ({
      ...f,
      source: p?.source ?? f.source ?? '',
      ...(p
        ? { firstName: p.firstName, lastName: p.lastName, gender: p.gender ?? '', dob: p.dob ?? '', classKey: p.classKey ?? '', fatherName: p.parentName, fatherMobile: p.mobile }
        : {}),
    }));
  }, [data, seeded]);

  const locked = !data || !data.can.register || !!data.existing || data.noClasses || !data.year;
  const cls = data?.classes.find((c) => c.key === form.classKey);
  const rteLabel = data?.classes.find((c) => c.key === data.rteClass)?.label ?? 'the RTE entry class';
  const rteReason = !data?.rteClass ? 'Set the RTE entry class in Admission settings first.' : form.classKey !== data.rteClass ? `RTE seats are for ${rteLabel} only.` : undefined;
  const rteOff = !!rteReason;

  // If the chosen class cannot be RTE, fall back to General.
  useEffect(() => {
    if (quota === 'rte' && rteOff) setQuota('general');
  }, [quota, rteOff]);

  // Ask the server while the person types: is this child already registered, how old is the child on the cut-off date.
  const checkKey = [form.firstName, form.dob, form.classKey].join('|');
  useEffect(() => {
    if (locked) return;
    const ready = form.dob && realDate(form.dob);
    if (!ready) {
      setCheck(null);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      runCheck({ schoolId, firstName: form.firstName.trim() || undefined, dob: form.dob, classKey: form.classKey || undefined })
        .unwrap()
        .then((r) => live && setCheck(r))
        .catch(() => undefined);
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // checkKey holds every input of the check
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkKey, locked, schoolId]);

  const age: AgeCheckDto | null = check?.age ?? null;
  const below = age?.status === 'below_minimum';
  const duplicate = check?.duplicate ?? null;
  const fee = data?.registrationFee ?? 0;
  const feeDue = quota !== 'rte' && fee > 0;
  const extrasOn = data?.extras ?? [];

  const buildBody = (): RegisterRequest => ({
    ...childBody(form, extrasOn),
    quota,
    ...(enquiry ? { enquiryId: enquiry } : {}),
    ...(below && relax ? { ageRelaxationReason: relaxReason.trim() } : {}),
    ...(feeDue ? { fee: { mode: feeMode, ...(feeRef.trim() ? { reference: feeRef.trim() } : {}) } } : {}),
  });

  const onSubmit = async () => {
    setFormError(null);
    const body = buildBody();
    const parsed = registerSchema.safeParse(body);
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (below && !relax && !next.ageRelaxationReason) next.ageRelaxationReason = age?.belowMessage ?? 'Below the minimum age';
    if (below && relax && relaxReason.trim().length < 5) next.ageRelaxationReason = REASON_TOO_SHORT;
    if (feeDue && payNeedsReference(feeMode) && !feeRef.trim()) next['fee.reference'] = REFERENCE_NEEDED;
    if (duplicate) next.firstName = `An open application for ${form.firstName.trim()} ${form.lastName.trim()} already exists.`;
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await register({ schoolId, body }).unwrap();
      toast(r.receiptNo ? `Application ${r.number} created. Receipt sent on WhatsApp.` : `Application ${r.number} created.`);
      navigate(`/schools/${schoolId}/admissions/applications/${r.id}`);
    } catch (e) {
      if (errorCode(e) === 'DUPLICATE_APPLICATION') {
        setErrors({ firstName: errorMessage(e) });
        focusFirstError();
        return;
      }
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  const backTo = enquiry ? `/schools/${schoolId}/admissions/enquiries/${enquiry}` : `/schools/${schoolId}/admissions/applications`;
  const err = (k: string) => errors[k] || undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        title="Register this child"
        subtitle={data ? `${data.schoolName}${data.year ? ` · Admissions for ${data.year.name}` : ''}` : undefined}
        breadcrumb={[
          ...(isTrust ? [{ label: 'Schools', to: '/schools' }] : []),
          { label: 'Applications', to: `/schools/${schoolId}/admissions/applications` },
          { label: 'Register this child' },
        ]}
      />
      <QueryState loading={options.isLoading} error={options.error} retry={() => void options.refetch()} lines={10}>
        {data && (
          <>
            {data.readOnlyReason && <Alert tone="info">{data.readOnlyReason}</Alert>}
            {!data.year && (
              <Alert tone="warning" title="No year chosen" action={<ButtonLink to={`/schools/${schoolId}/admissions/settings`} variant="secondary" size="sm">Admission settings</ButtonLink>}>
                Choose the academic year to admit for in Admission settings first.
              </Alert>
            )}
            {data.year && data.noClasses && (
              <EmptyState title="No classes in this year yet" actions={<ButtonLink to={`/schools/${schoolId}/admissions/applications`} variant="secondary">Back to applications</ButtonLink>}>
                {data.year.name} has no classes yet. Set up the classes for the year, then register the child.
              </EmptyState>
            )}
            {data.existing && (
              <Alert tone="info" title="Already registered" action={<ButtonLink to={`/schools/${schoolId}/admissions/applications/${data.existing.id}`} variant="secondary" size="sm">Open application</ButtonLink>}>
                {data.existing.name} has application {data.existing.number}.
              </Alert>
            )}
            {!data.can.register && !data.readOnlyReason && !data.existing && <Alert tone="info">Your role cannot register children.</Alert>}

            {!(data.noClasses || !data.year) && (
              <Form
                className={styles.formWide}
                onSubmit={(e) => {
                  e.preventDefault();
                  void onSubmit();
                }}
              >
                <div className={styles.stack}>
                  {formError && <Alert tone="danger">{formError}</Alert>}
                  {Object.values(errors).some(Boolean) && <Alert tone="danger">Some fields need your attention. They are marked below.</Alert>}
                  {duplicate && (
                    <Alert tone="danger" action={<Link to={`/schools/${schoolId}/admissions/applications/${duplicate.id}`}>Open {duplicate.number}</Link>}>
                      An open application for {duplicate.name} already exists.
                    </Alert>
                  )}

                  <Card title="Child">
                    <ChildFields
                      form={form}
                      set={set}
                      errors={errors}
                      disabled={locked}
                      classes={data.classes}
                      today={today}
                      age={age}
                      ageNote={
                        below && (
                          <div className={styles.stack}>
                            <Checkbox label="Ask the Principal for age relaxation" checked={relax} onChange={(e) => setRelax(e.target.checked)} disabled={locked} error={!relax ? err('ageRelaxationReason') : undefined} />
                            {relax && (
                              <TextArea
                                label="Reason for age relaxation"
                                required
                                value={relaxReason}
                                onChange={(e) => setRelaxReason(e.target.value)}
                                error={err('ageRelaxationReason')}
                                helper="The Principal reads this and decides together with the admission."
                                disabled={locked}
                              />
                            )}
                          </div>
                        )
                      }
                    />
                    {err('firstName') && duplicate && <p className={styles.small}>{err('firstName')}</p>}
                  </Card>

                  <Card title="Parents">
                    <ParentFields form={form} set={set} errors={errors} disabled={locked} />
                  </Card>

                  <Card title="Address">
                    <AddressBlock form={form} set={set} errors={errors} disabled={locked} />
                  </Card>

                  {extrasOn.length > 0 && (
                    <Card title="More details">
                      <ExtrasFields form={form} set={set} errors={errors} disabled={locked} extras={extrasOn} />
                    </Card>
                  )}

                  <Card title="Quota and fee">
                    <div className={styles.stack}>
                      <div className={styles.pair}>
                        <Select
                          label="How did the parent hear about us"
                          value={form.source}
                          onChange={(e) => set({ source: e.target.value })}
                          disabled={locked}
                          options={[{ value: '', label: 'Not given' }, ...data.sources.map((s) => ({ value: s, label: s }))]}
                        />
                      </div>
                      <RadioGroup legend="Quota" inline error={err('quota')}>
                        {QUOTAS.map((q) => (
                          <Radio
                            key={q}
                            name="quota"
                            value={q}
                            label={QUOTA_LABELS[q]}
                            checked={quota === q}
                            onChange={() => setQuota(q)}
                            disabled={locked || (q === 'rte' && rteOff)}
                            helper={q === 'rte' && rteOff ? rteReason : undefined}
                          />
                        ))}
                      </RadioGroup>
                      {quota === 'rte' ? (
                        <Alert tone="info">RTE applications pay no registration fee and hold one of the reserved RTE seats.</Alert>
                      ) : fee > 0 ? (
                        <div className={styles.triple}>
                          <TextField label="Registration fee" value={formatINR(fee)} disabled readOnly helper="Set in Admission settings" />
                          <Select label="Paid by" value={feeMode} onChange={(e) => setFeeMode(e.target.value as FeeMode)} error={err('fee.mode')} disabled={locked} options={REG_FEE_MODES.map((m) => ({ value: m, label: m }))} />
                          <TextField
                            label="Payment reference"
                            required={payNeedsReference(feeMode)}
                            value={feeRef}
                            onChange={(e) => setFeeRef(e.target.value)}
                            error={err('fee.reference')}
                            disabled={locked || !payNeedsReference(feeMode)}
                            helper={payNeedsReference(feeMode) ? 'The UPI transaction ID or the card slip number' : 'Not needed for cash'}
                          />
                        </div>
                      ) : (
                        <Alert tone="info">No registration fee is set for this school.</Alert>
                      )}
                      {cls && cls.free !== undefined && cls.free <= 0 && quota !== 'rte' && <Alert tone="warning">{cls.label} has no seat free now. The child can still be registered; the Principal decides.</Alert>}
                    </div>
                  </Card>

                  <div className={styles.stickyFooter}>
                    <Button variant="secondary" onClick={() => navigate(backTo)}>
                      Cancel
                    </Button>
                    <Button type="submit" loading={saving} disabled={locked}>
                      {feeDue ? 'Register and record fee' : 'Register this child'}
                    </Button>
                  </div>
                </div>
              </Form>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
