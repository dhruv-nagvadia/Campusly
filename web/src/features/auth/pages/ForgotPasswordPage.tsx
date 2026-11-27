import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useForgotPasswordMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Form, TextField } from '@/components/ui';
import { applyFieldErrors } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { emailSchema } from '@/lib/validation';

const schema = z.object({ email: emailSchema });
type FormValues = z.infer<typeof schema>;

/** Flow 1, screen 6: Forgot password. The answer is always the same so nobody can probe for accounts. */
export function ForgotPasswordPage() {
  useDocumentTitle('Forgot password');
  const navigate = useNavigate();
  const [send, { isLoading }] = useForgotPasswordMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async ({ email }) => {
    setNotice(null);
    try {
      await send({ email }).unwrap();
      navigate('/forgot-password/sent', { state: { email } });
    } catch (e) {
      if (!applyFieldErrors(e, setError)) setNotice(errorMessage(e));
    }
  });

  return (
    <AuthLayout>
      <AuthCard
        title="Forgot password"
        subtitle="Enter your email. If it has an account, we send a link to set a new password."
        footer={<Link to="/sign-in/email">Back to sign in</Link>}
      >
        <Form onSubmit={onSubmit}>
          {notice && <Alert tone="danger">{notice}</Alert>}
          <TextField label="Email" type="email" autoComplete="username" required autoFocus error={errors.email?.message} {...register('email')} />
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Send reset link
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
