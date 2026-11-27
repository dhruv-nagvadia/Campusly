import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { OnlineSettingsDto } from '@/api/dto/online';
import { useGetOnlineSettingsQuery, useSaveOnlineSettingsMutation } from '@/api/endpoints/online';
import { QueryState } from '@/components/layout/QueryState';
import { Alert, Button, Card, Radio, RadioGroup, Switch, useToast } from '@/components/ui';
import { NO_METHODS, PAY_METHODS, type PayMethod } from '@/domain/onlinePay';
import { formatDateTime } from '@/lib/format';
import { serverFields } from '../../../students/forms';
import feeStyles from '../../fees.module.css';
import styles from './online.module.css';

const OFF_NOTE = 'Switching this off stops new orders. Orders already started can still finish.';
const PARENT_FEE_REASON = 'Charging parents a convenience fee is not available in this release.';

interface Draft {
  enabled: boolean;
  methods: Record<PayMethod, boolean>;
}

const toDraft = (d: OnlineSettingsDto): Draft => ({ enabled: d.enabled, methods: { ...d.methods } });
const same = (a: Draft, b: Draft): boolean => a.enabled === b.enabled && PAY_METHODS.every((m) => a.methods[m] === b.methods[m]);

/** Tab 4: whether the school takes online payments, and by which methods. The Accountant and the Principal change it; others read it. */
export function OnlineSettingsTab({ schoolId }: { schoolId: string }) {
  const { data, isLoading, error, refetch } = useGetOnlineSettingsQuery({ schoolId });
  return (
    <QueryState loading={isLoading} error={error} retry={() => void refetch()} lines={8}>
      {data && (
        <div className={styles.settingsGrid}>
          <Card title="Online payment settings">
            <SettingsForm key={`${data.updatedAt ?? 0}-${data.enabled}`} schoolId={schoolId} data={data} />
          </Card>
        </div>
      )}
    </QueryState>
  );
}

function SettingsForm({ schoolId, data }: { schoolId: string; data: OnlineSettingsDto }) {
  const toast = useToast();
  const [save, { isLoading: saving }] = useSaveOnlineSettingsMutation();
  const [draft, setDraft] = useState<Draft>(() => toDraft(data));
  const [serverMethods, setServerMethods] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const base = toDraft(data);
  const dirty = !same(base, draft);
  const noMethod = draft.enabled && !PAY_METHODS.some((m) => draft.methods[m]);
  const methodsError = noMethod ? NO_METHODS : serverMethods;
  const locked = !data.can.settings || saving;

  const setMethod = (method: PayMethod, on: boolean) => {
    setServerMethods(undefined);
    setDraft((d) => ({ ...d, methods: { ...d.methods, [method]: on } }));
  };

  const submit = async () => {
    setFormError(null);
    if (noMethod) return;
    try {
      await save({ schoolId, body: { enabled: draft.enabled, methods: draft.methods } }).unwrap();
      toast('Online payment settings saved.');
    } catch (e) {
      const fields = serverFields(e);
      if (fields?.methods) setServerMethods(fields.methods);
      else setFormError(errorMessage(e));
    }
  };

  const discard = () => {
    setDraft(base);
    setServerMethods(undefined);
    setFormError(null);
  };

  return (
    <form
      noValidate
      className={feeStyles.stack}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {data.reason && <Alert tone="info">{data.reason}</Alert>}
      {formError && <Alert tone="danger">{formError}</Alert>}

      <Switch label="Accept online payments" helper={OFF_NOTE} checked={draft.enabled} onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))} disabled={locked} />

      <fieldset className={styles.group}>
        <legend className={styles.legend}>Methods</legend>
        {PAY_METHODS.map((m) => (
          <Switch key={m} label={m} checked={draft.methods[m]} onChange={(e) => setMethod(m, e.target.checked)} disabled={locked} />
        ))}
        {methodsError && (
          <p role="alert" className={styles.fieldError}>
            {methodsError}
          </p>
        )}
      </fieldset>

      <RadioGroup legend="Who pays the gateway fee">
        <Radio name="feePayer" label="School" checked={data.feePayer === 'School'} onChange={() => undefined} disabled={!data.can.settings} />
        <Radio name="feePayer" label="Parent" helper={PARENT_FEE_REASON} checked={false} onChange={() => undefined} disabled />
      </RadioGroup>

      <div className={styles.settingsButtons}>
        <Button type="submit" loading={saving} disabled={!data.can.settings || !dirty || noMethod}>
          Save
        </Button>
        <Button variant="secondary" onClick={discard} disabled={!dirty || saving}>
          Discard changes
        </Button>
      </div>
      <p className={feeStyles.small}>{data.updatedBy && data.updatedAt ? `Last changed by ${data.updatedBy} on ${formatDateTime(data.updatedAt)}.` : 'Not changed yet.'}</p>
    </form>
  );
}
