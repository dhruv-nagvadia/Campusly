import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useSignInWithEmailMutation } from '@/api/endpoints/auth';
import { errorCode, errorMessage } from '@/api/dto/common';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Form, PasswordField, TextField } from '@/components/ui';
import { applyFieldErrors, retryAfter } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { emailSchema } from '@/lib/validation';
import { nextAuthPath } from '../nextStep';

const schema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });
type FormValues = z.infer<typeof schema>;

/** Flow 1, screen 5: Sign in with email and password (for organizations that turned it on). */
export function SignInEmailPage() {
  useDocumentTitle('Sign in with email');
  const navigate = useNavigate();
  const [signIn, { isLoading }] = useSignInWithEmailMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null);
    try {
      const res = await signIn(values).unwrap();
      navigate(nextAuthPath(res.session), { replace: true });
    } catch (e) {
      if (applyFieldErrors(e, setError)) return;
      if (errorCode(e) === 'ACCOUNT_LOCKED') {
        navigate(`/account-locked?type=email&retry=${retryAfter(e) ?? 900}`, { replace: true });
        return;
      }
      setNotice(errorMessage(e));
    }
  });

  return (
    <AuthLayout>
      <AuthCard
        title="Sign in with email"
        subtitle="Use the email and password your school gave you."
        footer={<Link to="/sign-in">Use mobile and OTP instead</Link>}
      >
        <Form onSubmit={onSubmit}>
          {notice && <Alert tone="danger">{notice}</Alert>}
          <TextField label="Email" type="email" autoComplete="username" required autoFocus error={errors.email?.message} {...register('email')} />
          <PasswordField label="Password" required error={errors.password?.message} {...register('password')} />
          <Link to="/forgot-password">Forgot password?</Link>
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Sign in
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
