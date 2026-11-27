import { useState } from 'react';
import { errorMessage } from '@/api/dto/common';
import type { FeeAccountDto } from '@/api/dto/fees';
import { useCreateFeeAccountMutation, useUpdateFeeAccountMutation } from '@/api/endpoints/fees';
import { Alert, Button, Checkbox, Drawer, TextField, useToast } from '@/components/ui';
import { feeAccountSchema } from '@/lib/validationFees';
import { focusFirstError, serverFields, zodErrors, type FormErrors } from '../../students/forms';
import styles from '../fees.module.css';

interface Props {
  account: FeeAccountDto | null;
  onClose: () => void;
}

/** Screen 9: add or edit a receiving account (a legal entity with its own bank details and receipt series). Owner only. */
export function AccountDrawer({ account, onClose }: Props) {
  const toast = useToast();
  const [create, creating] = useCreateFeeAccountMutation();
  const [update, updating] = useUpdateFeeAccountMutation();
  const busy = creating.isLoading || updating.isLoading;
  const [holder, setHolder] = useState(account?.holder ?? '');
  const [shortName, setShortName] = useState(account?.shortName ?? '');
  const [bank, setBank] = useState(account?.bank ?? '');
  const [accountNo, setAccountNo] = useState(account?.accountNo ?? '');
  const [ifsc, setIfsc] = useState(account?.ifsc ?? '');
  const [pan, setPan] = useState(account?.pan ?? '');
  const [prefix, setPrefix] = useState(account?.prefix ?? '');
  const [active, setActive] = useState(account?.active ?? true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const main = !!account?.main;
  const usedSeries = !!account?.used;

  const submit = async () => {
    setFormError(null);
    const parsed = feeAccountSchema.safeParse({ holder, shortName, bank, accountNo, ifsc, pan, prefix, active });
    const next: FormErrors = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!main && !prefix.trim()) next.prefix = 'Enter the receipt prefix';
    if (Object.keys(next).length > 0) {
      setErrors(next);
      focusFirstError();
      return;
    }
    setErrors({});
    const data = parsed.success ? parsed.data : null;
    if (!data) return;
    const body = { holder: data.holder, ...(data.shortName ? { shortName: data.shortName } : {}), bank: data.bank, accountNo: data.accountNo, ifsc: data.ifsc, pan: data.pan, ...(data.prefix ? { prefix: data.prefix } : {}), ...(account ? { active } : {}) };
    try {
      if (account) await update({ id: account.id, body }).unwrap();
      else await create(body).unwrap();
      toast('Receiving account saved');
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
      title={account ? 'Edit receiving account' : 'Add receiving account'}
      subtitle={account ? account.shortName || account.holder : 'A legal entity that receives money, with its own bank details and receipt series.'}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void submit()}>
            Save account
          </Button>
        </div>
      }
    >
      <div className={styles.stack}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Account holder name" required maxLength={110} value={holder} onChange={(e) => setHolder(e.target.value)} error={errors.holder} />
        <TextField label="Short name" maxLength={25} value={shortName} onChange={(e) => setShortName(e.target.value)} error={errors.shortName} helper="Up to 20 characters. Shown in lists." />
        <TextField label="Bank" required value={bank} onChange={(e) => setBank(e.target.value)} error={errors.bank} />
        <TextField label="Account number" required inputMode="numeric" value={accountNo} onChange={(e) => setAccountNo(e.target.value)} error={errors.accountNo} helper="9 to 18 digits" />
        <div className={styles.pair}>
          <TextField label="IFSC" required maxLength={11} value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} error={errors.ifsc} helper="For example HDFC0001234" />
          <TextField label="PAN" required maxLength={10} value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} error={errors.pan} helper="For example ABCDE1234F" />
        </div>
        {main ? (
          <Alert tone="info">The main account has no prefix of its own. Its receipts use each school's receipt prefix from School settings.</Alert>
        ) : (
          <TextField
            label="Receipt prefix"
            required
            maxLength={14}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            disabled={usedSeries}
            error={errors.prefix}
            helper={usedSeries ? 'Receipts already use this series.' : 'Up to 12 characters: letters, digits, slash and dash. For example TRN/26-27/'}
          />
        )}
        {account && <p className={styles.small}>Last receipt number {account.lastNo}</p>}
        {account && <Checkbox label="Active" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={main} helper={main ? 'The main account cannot be made inactive.' : undefined} />}
      </div>
    </Drawer>
  );
}
