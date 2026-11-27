import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useConsoleSignInMutation } from '@/api/endpoints/auth';
import { errorMessage } from '@/api/dto/common';
import { useAppSelector } from '@/app/hooks';
import { AuthCard } from '@/components/layout/AuthCard';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, Button, Form, PasswordField, TextField } from '@/components/ui';
import { selectSession } from '@/features/session/sessionSlice';
import { applyFieldErrors } from '@/lib/forms';
import { useDocumentTitle } from '@/lib/hooks';
import { emailSchema } from '@/lib/validation';
import { nextAuthPath } from '../auth/nextStep';

const schema = z.object({ email: emailSchema, password: z.string().min(1, 'Enter your password') });
type FormValues = z.infer<typeof schema>;

/** Flow 1, screen 14: Platform console sign-in (email + password). The second step follows (screen 15). */
export function ConsoleSignInPage() {
  useDocumentTitle('Console sign in');
  const navigate = useNavigate();
  const session = useAppSelector(selectSession);
  const [signIn, { isLoading }] = useConsoleSignInMutation();
  const [notice, setNotice] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  if (session?.surface === 'console' && session.twoStepDone) return <Navigate to={nextAuthPath(session)} replace />;

  const onSubmit = handleSubmit(async (values) => {
    setNotice(null);
    try {
      const challenge = await signIn(values).unwrap();
      navigate(challenge.needsSetup ? '/console/setup' : '/console/two-step');
    } catch (e) {
      if (!applyFieldErrors(e, setError)) setNotice(errorMessage(e));
    }
  });

  return (
    <AuthLayout variant="console">
      <AuthCard title="Platform console" subtitle="Sign in with your Campusly email. A second step follows." footer={<Link to="/sign-in">School sign-in</Link>}>
        <Form onSubmit={onSubmit}>
          {notice && <Alert tone="danger">{notice}</Alert>}
          <TextField label="Email" type="email" autoComplete="username" required autoFocus error={errors.email?.message} {...register('email')} />
          <PasswordField label="Password" required error={errors.password?.message} {...register('password')} />
          <Button type="submit" size="lg" fullWidth loading={isLoading}>
            Continue
          </Button>
        </Form>
      </AuthCard>
    </AuthLayout>
  );
}
