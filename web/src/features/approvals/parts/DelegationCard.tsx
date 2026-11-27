import { useEffect, useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { DelegationDto } from '@/api/dto/approvals';
import { useGetDelegationQuery, useSaveDelegationMutation } from '@/api/endpoints/approvals';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Badge, Button, Card, Checkbox, Select, TextField, useToast } from '@/components/ui';
import { istDay } from '@/domain/billing';
import { formatDate } from '@/lib/format';
import { PICK_TODAY_OR_LATER } from '@/lib/validationFees';
import { focusFirstError, serverFields, type FormErrors } from '../../students/forms';
import styles from '../approvals.module.css';

/** Screen 6: keep requests moving while an approver is away. A card on Approval rules (Trust Owner) and a panel on the inbox (Principal). */
export function DelegationCard({ scope }: { scope: 'trustee' | 'principal' }) {
  const { data, isLoading, error, refetch } = useGetDelegationQuery(scope);
  return (
    <Card title="Delegation while away">
      <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={4}>
        {data && <DelegationForm key={data.current ? `${data.current.toId}-${data.current.until}-${data.current.enabled}` : 'none'} data={data} />}
      </QueryState>
    </Card>
  );
}

function DelegationForm({ data }: { data: DelegationDto }) {
  const toast = useToast();
  const [save, { isLoading }] = useSaveDelegationMutation();
  const today = istDay(Date.now());
  const cur = data.current;
  const [toId, setToId] = useState(cur?.toId ?? '');
  const [until, setUntil] = useState(cur?.until ?? '');
  const [enabled, setEnabled] = useState(cur?.enabled ?? false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const roleWord = data.scope === 'trustee' ? 'Trustee' : 'Principal';
  const locked = !data.canSet;
  const nobody = data.candidates.length === 0;

  useEffect(() => setSaved(null), [toId, until, enabled]);

  const submit = async () => {
    setFormError(null);
    const next: FormErrors = {};
    if (!toId) next.toId = 'Pick a member';
    if (!until) next.until = 'Required';
    else if (until < today) next.until = PICK_TODAY_OR_LATER;
    if (Object.keys(next).length > 0 && enabled) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    try {
      const r = await save({ scope: data.scope, toId: toId || (cur?.toId ?? ''), until: until || (cur?.until ?? today), enabled }).unwrap();
      const c = r.current;
      const line = c && c.enabled ? `${c.toName} can approve ${roleWord} requests until ${formatDate(c.until)}` : 'Delegation off';
      setSaved(line);
      toast(line);
    } catch (e) {
      const fields = serverFields(e);
      if (fields) {
        setErrors(fields);
        focusFirstError();
      } else setFormError(errorMessage(e));
    }
  };

  return (
    <div className={styles.stack}>
      <div className={styles.inline}>
        {cur?.active ? <Badge tone="success">{`Active until ${formatDate(cur.until)}`}</Badge> : <Badge tone="neutral">Off</Badge>}
        <span className={styles.small}>{data.scope === 'trustee' ? 'For Trustee requests' : 'For Principal requests of this school'}</span>
      </div>
      {formError && <Alert tone="danger">{formError}</Alert>}
      {locked && data.reason && <Alert tone="info">{data.reason}</Alert>}
      {!locked && nobody && <Alert tone="info">There is no other member to choose yet. {data.scope === 'trustee' ? 'Add a Trustee with Owner, Full access or Approver level first.' : 'Add a Vice Principal to the school first.'}</Alert>}
      {saved && <Alert tone="success">{saved}</Alert>}
      <div className={styles.formRow}>
        <Select
          label="Member"
          value={toId}
          onChange={(e) => setToId(e.target.value)}
          disabled={locked || nobody}
          error={errors.toId}
          placeholder="Pick a member"
          options={data.candidates.map((c) => ({ value: c.personId, label: `${c.name} · ${c.label}` }))}
        />
        <TextField label="Until" type="date" min={today} value={until} onChange={(e) => setUntil(e.target.value)} disabled={locked || nobody} error={errors.until} />
      </div>
      <Checkbox label="Delegation on" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} disabled={locked || nobody} helper="Unticking and saving stops the delegation at once." />
      <div>
        <Button onClick={() => void submit()} loading={isLoading} disabled={locked || nobody} title={locked ? data.reason ?? undefined : undefined}>
          Save delegation
        </Button>
      </div>
    </div>
  );
}
