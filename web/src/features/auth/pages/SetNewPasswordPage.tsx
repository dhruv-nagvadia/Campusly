import { zodResolver } from '@hookform/resolvers/zod';
import { Link2Off } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { useCheckResetTokenQuery, useResetPasswordMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, EmptyState, Form, PasswordField, Spinner, useToast } from '@/components/ui';
import { applyFieldErrors } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { PASSWORD_RULE, passwordSchema } from '@/lib/validation';

const schema = z
  .object({ password: passwordSchema, confirm: z.string().min(1, 'Confirm your new password') })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'The two passwords do not match' });
type FormValues = z.infer<typeof schema>;

/** Flow 1, screen 8: Set a new password from the emailed link (single use). */
export function SetNewPasswordPage() {
  useDocumentTitle('Set a new password');
  const navigate = useNavigate();
  const toast = useToast();
  const token = useSearchParams()[0].get('token') ?? '';
  const check = useCheckResetTokenQuery(token, { skip: !token });
  const [save, { isLoading }] = useResetPasswordMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ password }) => {
    setNotice(null);
    try {
      await save({ token, password }).unwrap();
      toast('Password saved. Sign in with your new password.');
      navigate('/sign-in/email', { replace: true });
    } catch (e) {
      if (!applyFieldErrors(e, setError)) setNotice(errorMessage(e));
    }
  });

  if (token && check.isLoading) {
    return (
      <AuthLayout>
        <Spinner size="lg" label="Checking your link" />
      </AuthLayout>
    );
  }

  if (!token || check.isError || check.data?.valid === false) {
    return (
      <AuthLayout>
        <EmptyState icon={Link2Off} tone="warning" title="This link does not work" actions={<Link to="/forgot-password">Ask for a new link</Link>}>
          This link has expired or was already used.
        </EmptyState>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <AuthCard title="Set a new password" subtitle="Choose a password you have not used here before.">
        <Form onSubmit={onSubmit}>
          {notice && <Alert tone="danger">{notice}</Alert>}
          <PasswordField label="New password" autoComplete="new-password" required autoFocus helper={PASSWORD_RULE} error={errors.password?.message} {...register('password')} />
          <PasswordField label="Confirm password" autoComplete="new-password" required error={errors.confirm?.message} {...register('confirm')} />
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Save password
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
