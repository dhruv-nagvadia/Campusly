import { useState } from 'react';
import { useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import { errorMessage } from '@/api/dto/common';
import type { MemberDto } from '@/api/dto/trust';
import { useEditMemberMutation, useInviteMemberMutation } from '@/api/endpoints/trust';
import { Alert, Button, Checkbox, Drawer, Form, Radio, RadioGroup, Select, TextField, useToast } from '@/components/ui';
import { ACCESS_LEVELS, GOVERNANCE_ROLES, GRANTABLE_LEVELS, type AccessLevel, type GovernanceRole } from '@/domain/access';
import { applyFieldErrors } from '@/lib/forms';
import { formatMobile } from '@/lib/format';
import { editMemberSchema, inviteMemberSchema } from '@/lib/validation';
import styles from '../trust.module.css';

const FORM_ID = 'member-form';

interface FormValues {
  name: string;
  mobile: string;
  email: string;
  governanceRole: GovernanceRole | '';
  level: AccessLevel | '';
  branchMode: 'all' | 'selected';
  branches: string[];
}

/** Turn the form into the request body, so the same schema checks the form and the server call. */
function toRequest(v: FormValues) {
  const branchAccess = v.branchMode === 'all' ? ('all' as const) : v.branches;
  return { name: v.name, mobile: v.mobile, email: v.email, governanceRole: v.governanceRole, level: v.level, branchAccess };
}

function makeResolver(edit: boolean): Resolver<FormValues> {
  return (values) => {
    const req = toRequest(values);
    const result = edit ? editMemberSchema.safeParse(req) : inviteMemberSchema.safeParse(req);
    if (result.success) return { values, errors: {} };
    const errors: Record<string, { type: string; message: string }> = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] === 'branchAccess' ? 'branches' : String(issue.path[0]);
      errors[key] ??= { type: 'validation', message: issue.message };
    }
    return { values: {}, errors: errors as FieldErrors<FormValues> };
  };
}

interface MemberFormDrawerProps {
  /** Present when editing; absent when inviting. */
  member?: MemberDto;
  schools: { id: string; name: string }[];
  onClose: () => void;
}

/** Flow 3, screens 8 and 9: Invite member and Edit member share one form. */
export function MemberFormDrawer({ member, schools, onClose }: MemberFormDrawerProps) {
  const toast = useToast();
  const editing = !!member;
  const [invite, { isLoading: inviting }] = useInviteMemberMutation();
  const [edit, { isLoading: saving }] = useEditMemberMutation();
  const busy = inviting || saving;
  const [formError, setFormError] = useState<string | null>(null);
  const isOwnerRow = member?.level === 'Owner';

  const {
    register,
    handleSubmit,
    setError,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: makeResolver(editing),
    defaultValues: {
      name: member?.name ?? '',
      mobile: member?.mobile ?? '',
      email: member?.email ?? '',
      governanceRole: member?.governanceRole ?? '',
      level: member?.level ?? '',
      branchMode: member && member.branchAccess !== 'all' ? 'selected' : 'all',
      branches: member && member.branchAccess !== 'all' ? member.branchAccess : [],
    },
  });

  const mode = watch('branchMode');
  const picked = watch('branches');
  const levels = isOwnerRow ? ACCESS_LEVELS : GRANTABLE_LEVELS;
  const noSchools = schools.length === 0;

  const toggleBranch = (id: string, on: boolean) => setValue('branches', on ? [...picked, id] : picked.filter((b) => b !== id), { shouldValidate: true });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    const req = toRequest(values);
    try {
      if (member) {
        await edit({ id: member.id, email: req.email, governanceRole: req.governanceRole as GovernanceRole, level: req.level as AccessLevel, branchAccess: req.branchAccess }).unwrap();
        toast('Changes saved');
      } else {
        const created = await invite({
          name: req.name,
          mobile: req.mobile,
          email: req.email,
          governanceRole: req.governanceRole as GovernanceRole,
          level: req.level as Exclude<AccessLevel, 'Owner'>,
          branchAccess: req.branchAccess,
        }).unwrap();
        toast(
          created.status === 'pending'
            ? `Invite sent to ${formatMobile(created.mobile)} by SMS and WhatsApp`
            : `${created.name} was added. They see this Trust the next time they sign in.`,
        );
      }
      onClose();
    } catch (e) {
      // Server messages for branchAccess belong under the branch list.
      const handled = applyFieldErrors<FormValues>(e, (name, err) => setError(name === ('branchAccess' as never) ? 'branches' : name, err));
      if (!handled) setFormError(errorMessage(e));
    }
  });

  return (
    <Drawer
      open
      onClose={onClose}
      locked={busy}
      title={editing ? `Edit ${member.name}` : 'Invite member'}
      subtitle={editing ? 'Change the role, access level and branches.' : 'They get an SMS and WhatsApp message. The invite is valid for 7 days.'}
      footer={
        <div className={styles.footerButtons}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form={FORM_ID} loading={busy}>
            {editing ? 'Save changes' : 'Send invite'}
          </Button>
        </div>
      }
    >
      <Form id={FORM_ID} onSubmit={onSubmit}>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField
          {...register('name')}
          label="Full name"
          required
          autoComplete="off"
          disabled={editing}
          helper={editing ? 'Set when the person was invited.' : 'Shown in the member list and in the invite message.'}
          error={errors.name?.message}
        />
        <TextField
          {...register('mobile')}
          label="Mobile"
          required
          type="tel"
          inputMode="numeric"
          prefixNode="+91"
          autoComplete="off"
          disabled={editing}
          helper={editing ? 'This is their sign-in. It cannot be changed here.' : 'The invite is sent here. This is their sign-in.'}
          error={errors.mobile?.message}
        />
        <TextField {...register('email')} label="Email" type="email" autoComplete="off" helper="Optional. A backup way to reach them." error={errors.email?.message} />
        <Select
          {...register('governanceRole')}
          label="Governance role"
          required
          placeholder="Choose a role"
          options={GOVERNANCE_ROLES.map((r) => ({ value: r, label: r }))}
          helper="Shown in lists and on approvals."
          error={errors.governanceRole?.message}
        />
        <Select
          {...register('level')}
          label="Access level"
          required
          placeholder="Choose an access level"
          options={levels.map((l) => ({ value: l, label: l }))}
          helper={isOwnerRow ? 'Only an Owner can lower an Owner. A Trust must keep at least one.' : 'Ownership is transferred separately.'}
          error={errors.level?.message}
        />
        <RadioGroup legend="Branch access" error={errors.branches?.message}>
          <Radio {...register('branchMode')} value="all" label="All branches, including new ones" />
          <Radio
            {...register('branchMode')}
            value="selected"
            label="Only selected branches"
            disabled={noSchools}
            helper={noSchools ? 'Create a school first, then you can limit access to it.' : undefined}
          />
        </RadioGroup>
        {mode === 'selected' && !noSchools && (
          <div className={styles.formSection} role="group" aria-label="Branches">
            {schools.map((s) => (
              <Checkbox key={s.id} label={s.name} checked={picked.includes(s.id)} onChange={(e) => toggleBranch(s.id, e.target.checked)} />
            ))}
          </div>
        )}
      </Form>
    </Drawer>
  );
}
