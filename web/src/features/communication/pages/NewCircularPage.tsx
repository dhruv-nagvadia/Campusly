import { Lock } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAppSelector } from '@/app/hooks';
import { errorCode, errorMessage, isApiError } from '@/api/dto/common';
import type { AttachmentDto, AudienceOptionsDto, AudienceType, CircularChannel, CircularDetailDto, CircularInputDto, CircularKind } from '@/api/dto/communication';
import { useGetAudienceOptionsQuery, useGetCircularQuery, useResendCircularMutation, useSendCircularMutation } from '@/api/endpoints/communication';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, ButtonLink, Checkbox, EmptyState, PageHeader, Skeleton, Switch, TextArea, TextField, useToast } from '@/components/ui';
import { BODY_MAX, MSG, TITLE_MAX, checkText } from '@/domain/communication';
import { useDocumentTitle } from '@/lib/hooks';
import { id as newId } from '@/lib/ids';
import { selectActiveWorkspace } from '@/features/session/sessionSlice';
import { useSchoolArea } from '../../admissions/useSchoolArea';
import { focusFirstError, serverFields } from '../../students/forms';
import styles from '../circularCompose.module.css';
import { CircularAttachments } from '../parts/CircularAttachments';
import { CircularAudienceCount, CircularAudiencePicker, useAudienceCount } from '../parts/CircularAudience';
import { CircularPreview } from '../parts/CircularPreview';
import { checkFormFields, FormComposerFields, FormPreview, KindChoice } from '../parts/FormComposerFields';
import { CHANNEL_LABEL } from '../parts/CircularUi';

type Mode = 'new' | 'edit' | 'correct';
const CHANNELS: CircularChannel[] = ['app', 'whatsapp', 'sms', 'email'];

/** Flow 14a-1, screen A2: write a circular, choose who gets it, see the count and the cost, and send it (or send it for approval). */
export function NewCircularPage() {
  const { schoolId } = useSchoolArea();
  const { circularId } = useParams();
  const [params] = useSearchParams();
  const correctsId = params.get('corrects') ?? '';
  const mode: Mode = circularId ? 'edit' : correctsId ? 'correct' : 'new';
  const sourceId = circularId ?? correctsId;
  useDocumentTitle(mode === 'edit' ? 'Edit circular' : mode === 'correct' ? 'Send a correction' : 'New circular');

  const options = useGetAudienceOptionsQuery({ schoolId });
  const source = useGetCircularQuery({ schoolId, circularId: sourceId }, { skip: !sourceId });
  const back = `/schools/${schoolId}/circulars`;
  const title = mode === 'edit' ? 'Edit circular' : mode === 'correct' ? 'Send a correction' : 'New circular';
  const subtitle = 'Write it once. Parents get it in the app first, then on WhatsApp if they have not read it.';

  const denied = (isApiError(options.error) && options.error.status === 403) || (!!options.data && options.data.types.filter((t) => t !== 'route').length === 0);
  const blocked = (reason: string) => (
    <EmptyState icon={Lock} title={reason} actions={<ButtonLink to={sourceId ? `${back}/${sourceId}` : back} variant="secondary" size="sm">Back</ButtonLink>} />
  );

  let content;
  if (denied) {
    content = (
      <EmptyState icon={Lock} title="You cannot send circulars.">
        {options.data ? 'You are not a class teacher or a teacher of a division yet.' : errorMessage(options.error)}
      </EmptyState>
    );
  } else if (source.data && mode === 'edit' && !source.data.can.edit) {
    content = blocked(source.data.readOnlyReason ?? 'Only a returned circular can be edited.');
  } else if (source.data && mode === 'correct' && !source.data.can.correct) {
    content = blocked(source.data.readOnlyReason ?? 'This circular cannot be corrected.');
  } else {
    content = (
      <QueryState loading={options.isLoading || (!!sourceId && source.isLoading)} error={options.data ? source.error : options.error} retry={() => void (options.data ? source.refetch() : options.refetch())} lines={10}>
        {options.data && (sourceId ? source.data : true) ? (
          <Composer key={`${mode}-${sourceId}`} schoolId={schoolId} mode={mode} options={options.data} source={source.data} correctsId={mode === 'correct' ? correctsId : ''} circularId={circularId ?? ''} />
        ) : (
          <Skeleton lines={10} />
        )}
      </QueryState>
    );
  }

  return (
    <div className={styles.page}>
      <PageHeader title={title} subtitle={subtitle} breadcrumb={[{ label: 'Circulars', to: back }, { label: title }]} />
      {content}
    </div>
  );
}

interface ComposerProps {
  schoolId: string;
  mode: Mode;
  options: AudienceOptionsDto;
  source: CircularDetailDto | undefined;
  correctsId: string;
  circularId: string;
}

function Composer({ schoolId, mode, options, source, correctsId, circularId }: ComposerProps) {
  const navigate = useNavigate();
  const toast = useToast();
  const school = useAppSelector(selectActiveWorkspace)?.school?.name ?? 'your school';
  const [send, { isLoading: sending }] = useSendCircularMutation();
  const [resend, { isLoading: resending }] = useResendCircularMutation();
  const busy = sending || resending;
  const types = options.types.filter((t) => t !== 'route');

  const [kind, setKind] = useState<CircularKind>(mode === 'edit' && source ? source.kind : 'circular');
  const [pollOptions, setPollOptions] = useState<string[]>(mode === 'edit' && source?.options && source.options.length > 0 ? source.options : ['', '']);
  const [closeOn, setCloseOn] = useState(mode === 'edit' ? (source?.form?.closesOn ?? '') : '');
  const [title, setTitle] = useState(mode === 'correct' && source ? `Correction: ${source.title}` : (source?.title ?? ''));
  const [body, setBody] = useState(mode === 'edit' ? (source?.body ?? '') : '');
  const [type, setType] = useState<AudienceType | ''>(source?.audience.type ?? (types.length === 1 ? (types[0] ?? '') : ''));
  const [ids, setIds] = useState<string[]>(source?.audience.ids ?? []);
  const [channels, setChannels] = useState<CircularChannel[]>(mode === 'edit' && source ? source.channels : options.channelsDefault);
  const [emergency, setEmergency] = useState(mode === 'edit' ? (source?.emergency ?? false) : false);
  const [urgent, setUrgent] = useState(mode === 'edit' ? (source?.urgent ?? false) : false);
  const [files, setFiles] = useState<AttachmentDto[]>(mode === 'edit' ? (source?.attachments ?? []) : []);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const kept = useRef<CircularChannel[]>(channels);
  const requestId = useRef(newId('req'));

  const count = useAudienceCount(schoolId, type, ids, channels);
  const staff = type === 'staff';
  const isForm = kind === 'poll' || kind === 'consent';
  // A poll or a consent form goes to parents only (R2): All staff is not offered for it.
  const pickerOptions: AudienceOptionsDto = isForm ? { ...options, types: options.types.filter((t) => t !== 'staff') } : options;

  const pickKind = (k: CircularKind) => {
    if (k === kind) return;
    if ((k === 'poll' || k === 'consent') && staff) {
      setChannels(kept.current.length > 0 ? kept.current : options.channelsDefault);
      setType('');
      setIds([]);
    }
    setKind(k);
    setErrors((e) => ({ ...e, kind: '', options: '', closeOn: '' }));
  };

  const pickType = (t: AudienceType) => {
    if (t === type) return;
    if (t === 'staff') {
      kept.current = channels;
      setChannels(['app']);
    } else if (staff) {
      setChannels(kept.current.length > 0 ? kept.current : options.channelsDefault);
    }
    setType(t);
    setIds([]);
    setErrors((e) => ({ ...e, audience: '' }));
  };

  const toggleChannel = (c: CircularChannel, on: boolean) => {
    setChannels((list) => (on ? [...list, c] : list.filter((x) => x !== c)));
    setErrors((e) => ({ ...e, channels: '' }));
  };

  const validate = (): Record<string, string> => {
    const out: Record<string, string> = checkText(title, body);
    if (!type) out.audience = MSG.audience;
    else if ((type === 'class' || type === 'division') && ids.length === 0) out.audience = type === 'class' ? 'Pick at least one class' : 'Pick at least one division';
    if (channels.length === 0) out.channels = MSG.channels;
    if (kind === 'poll' || kind === 'consent') Object.assign(out, checkFormFields(kind, pollOptions, closeOn));
    return out;
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0 || !type) {
      focusFirstError();
      return;
    }
    const input: CircularInputDto = {
      kind,
      title: title.trim(),
      body: body.trim(),
      audience: { type, ids: type === 'class' || type === 'division' ? ids : [] },
      channels,
      ...(options.canEmergency && emergency ? { emergency: true } : {}),
      ...(urgent ? { urgent: true } : {}),
      ...(kind === 'poll' ? { options: pollOptions.map((o) => o.trim()).filter((o) => o !== '') } : {}),
      ...(isForm ? { closeOn } : {}),
      attachments: files,
      ...(correctsId ? { correctsId } : {}),
      clientRequestId: requestId.current,
    };
    try {
      const r = mode === 'edit' ? await resend({ schoolId, circularId, body: input }).unwrap() : await send({ schoolId, body: input }).unwrap();
      toast(r.message);
      navigate(`/schools/${schoolId}/circulars/${r.id}`);
    } catch (err) {
      // The server answered with a refusal: a new request id for the next try. A dropped connection keeps the id, so a retry cannot send twice.
      if (isApiError(err)) requestId.current = newId('req');
      const fields = serverFields(err);
      const code = errorCode(err);
      if (fields) {
        setErrors({ ...fields });
        const known = ['title', 'body', 'channels', 'audience', 'attachments', 'kind', 'options', 'closeOn'];
        if (!Object.keys(fields).some((k) => known.includes(k))) setFormError(errorMessage(err));
        focusFirstError();
      } else if (code === 'EMPTY_AUDIENCE') setErrors({ audience: MSG.empty });
      else if (code === 'FILE_INVALID' || code === 'ATTACHMENT_LIMIT') setErrors({ attachments: errorMessage(err) });
      else setFormError(errorMessage(err));
    }
  };

  const submitLabel = options.needsApproval ? 'Send for approval' : 'Send';
  const nobody = count.empty;
  const reason = nobody ? MSG.empty : null;
  const cancelTo = source && mode !== 'new' ? `/schools/${schoolId}/circulars/${source.id}` : `/schools/${schoolId}/circulars`;

  return (
    <form className={styles.layout} onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className={styles.form}>
        {mode === 'correct' && source && (
          <Alert tone="info">{`This corrects ${source.number}: ${source.title}. The first circular stays on record.`}</Alert>
        )}
        {options.needsApproval && options.approverText && <Alert tone="info">{`Your circular goes to ${options.approverText} first. Parents get it only after it is approved.`}</Alert>}
        {formError && <Alert tone="danger">{formError}</Alert>}

        <KindChoice kinds={options.kinds} kind={kind} onKind={pickKind} locked={mode === 'edit'} error={errors.kind || undefined} />
        <TextField label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title || undefined} helper={`${title.trim().length} of ${options.limits.titleMax || TITLE_MAX}`} autoComplete="off" />
        <TextArea
          label="Message"
          required
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          error={errors.body || undefined}
          helper={`${body.trim().length} of ${options.limits.bodyMax || BODY_MAX}. Do not write a child's name, marks or health details in a circular.`}
        />

        {(kind === 'poll' || kind === 'consent') && (
          <FormComposerFields kind={kind} options={pollOptions} onOptions={(next) => { setPollOptions(next); setErrors((e) => ({ ...e, options: '' })); }} closeOn={closeOn} onCloseOn={(v) => { setCloseOn(v); setErrors((e) => ({ ...e, closeOn: '' })); }} errors={errors} />
        )}

        <CircularAudiencePicker options={pickerOptions} type={type} ids={ids} error={errors.audience || undefined} onType={pickType} onIds={(next) => { setIds(next); setErrors((e) => ({ ...e, audience: '' })); }} />
        <CircularAudienceCount count={count} type={type} channels={channels} />

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Channels</legend>
          <div className={styles.channelRow}>
            {CHANNELS.map((c) => (
              <Checkbox key={c} label={CHANNEL_LABEL[c]} checked={channels.includes(c)} disabled={staff && c !== 'app'} onChange={(e) => toggleChannel(c, e.target.checked)} />
            ))}
          </div>
          {staff && <p className={styles.small}>{MSG.staffApp}</p>}
          {errors.channels && (
            <p role="alert" className={styles.fieldError}>
              {errors.channels}
            </p>
          )}
        </fieldset>

        <div className={styles.group}>
          {options.canEmergency && <Switch label="Emergency" helper="Sent on every channel at once, even in quiet hours." checked={emergency} onChange={(e) => setEmergency(e.target.checked)} />}
          <Switch label="Urgent" helper="App and WhatsApp go together at once, without the wait." checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
        </div>

        <fieldset className={styles.group}>
          <legend className={styles.legend}>Attachments</legend>
          <CircularAttachments files={files} onChange={setFiles} maxFiles={options.limits.attachments} maxMb={options.limits.fileMb} error={errors.attachments || undefined} />
        </fieldset>

        <div className={styles.actions}>
          <ButtonLink to={cancelTo} variant="secondary">
            Cancel
          </ButtonLink>
          <Button type="submit" loading={busy} disabled={!!reason} title={reason ?? undefined}>
            {submitLabel}
          </Button>
        </div>
        {reason && <p className={styles.small}>{reason}</p>}
      </div>

      <div className={styles.sticky}>
        <div className={styles.form}>
          {(kind === 'poll' || kind === 'consent') && <FormPreview kind={kind} title={title} options={pollOptions} closeOn={closeOn} />}
          <CircularPreview school={school} title={title} body={body} channels={channels} staff={staff} emergency={options.canEmergency && emergency} urgent={urgent} attachments={files} />
        </div>
      </div>
    </form>
  );
}
