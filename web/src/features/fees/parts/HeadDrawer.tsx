import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FeeAccountDto, FeeHeadDto, FeeHeadInput } from '@/api/dto/fees';
import { useCreateFeeHeadMutation, useUpdateFeeHeadMutation } from '@/api/endpoints/fees';
import { Alert, Button, Checkbox, Drawer, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { BILLINGS_FOR_TYPE, DEFAULT_BILLING, HEAD_NAME_MAX, PICKABLE_HEAD_TYPES, suggestHeadCode, type HeadBilling } from '@/domain/fees';
import { feeHeadSchema } from '@/lib/validationFees';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  head: FeeHeadDto | null;
  accounts: FeeAccountDto[];
  onClose: () => void;
}

type PickableType = (typeof PICKABLE_HEAD_TYPES)[number];

/** Screen 8: add or edit one fee head. */
export function HeadDrawer({ head, accounts, onClose }: Props) {
  const toast = useToast();
  const [create, creating] = useCreateFeeHeadMutation();
  const [update, updating] = useUpdateFeeHeadMutation();
  const busy = creating.isLoading || updating.isLoading;
  const used = head ? head.usedIn : 0;
  const [name, setName] = useState(head?.name ?? '');
  const [code, setCode] = useState(head?.code ?? '');
  const [type, setType] = useState<PickableType>((head && head.type !== 'System' ? head.type : 'Compulsory') as PickableType);
  const [billing, setBilling] = useState<HeadBilling>(head?.billing ?? DEFAULT_BILLING.Compulsory);
  const [accountId, setAccountId] = useState(head?.accountId ?? '');
  const [refundable, setRefundable] = useState(head?.refundable ?? false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const active = accounts.filter((a) => a.active || a.id === head?.accountId);
  const usedLine = used > 0 ? `Used in ${used} structure${used === 1 ? '' : 's'}, so the type is fixed.` : undefined;

  const pickType = (t: PickableType) => {
    setType(t);
    setBilling(DEFAULT_BILLING[t]);
    if (t !== 'One-time') setRefundable(false);
  };

  const submit = async () => {
    setFormError(null);
    const parsed = feeHeadSchema.safeParse({ name, code, type, billing, accountId, refundable });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      focusFirstError();
      return;
    }
    setErrors({});
    const body: FeeHeadInput = { name: parsed.data.name, ...(parsed.data.code ? { code: parsed.data.code } : {}), type: parsed.data.type, billing: parsed.data.billing as HeadBilling, accountId: parsed.data.accountId, refundable: parsed.data.refundable };
    try {
      if (head) await update({ id: head.id, body }).unwrap();
      else await create(body).unwrap();
      toast('Fee head saved');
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
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={head ? 'Edit fee head' : 'Add fee head'}
      subtitle={head ? head.name : 'Define a kind of charge once, then use it in every structure.'}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save fee head
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Name" required maxLength={HEAD_NAME_MAX + 10} value={name} onChange={(e) => setName(e.target.value)} error={errors.name} helper={`Up to ${HEAD_NAME_MAX} characters`} />
        <TextField label="Code" maxLength={3} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} error={errors.code} helper={`3 capital letters. Left empty, it becomes ${suggestHeadCode(name || 'the name')}.`} />
        <RadioGroup legend="Type" error={errors.type}>
          {PICKABLE_HEAD_TYPES.map((t) => (
            <Radio key={t} name="type" label={t} checked={type === t} disabled={used > 0} onChange={() => pickType(t)} />
          ))}
        </RadioGroup>
        {usedLine && <p className={styles.small}>{usedLine}</p>}
        <Select
          label="Billing"
          required
          value={billing}
          onChange={(e) => setBilling(e.target.value as HeadBilling)}
          disabled={used > 0 || BILLINGS_FOR_TYPE[type].length === 1}
          error={errors.billing}
          options={BILLINGS_FOR_TYPE[type].map((b) => ({ value: b, label: b }))}
        />
        <Select
          label="Paid into"
          required
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          error={errors.accountId}
          placeholder="Pick an account"
          options={active.map((a) => ({ value: a.id, label: `${a.main ? 'Main account' : a.shortName || a.holder}${a.prefix ? ` (${a.prefix})` : ''}` }))}
        />
        {type === 'One-time' && <Checkbox label="Refundable" checked={refundable} onChange={(e) => setRefundable(e.target.checked)} helper="For example, a caution deposit that is given back." />}
      </div>
    </Drawer>
  );
}
