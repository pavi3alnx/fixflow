import { useForm } from 'react-hook-form';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../../components/layout/auth-layout';
import { Button } from '../../../components/ui/button';
import { Input, PasswordInput } from '../../../components/ui/input';
import { Alert, Spinner } from '../../../components/ui/feedback';
import { FormField } from '../components/form-field';
import { useAuth } from '../hooks/auth-context';
import { useAuthForm } from '../hooks/use-auth-form';
import { loginSchema, type LoginValues } from '../schemas/auth-schemas';
import { safeDestination } from '../../../routes/paths';
import { toApiError } from '../../../services/api-client';
import emailIcon from '../../../assets/login-imgContainer.svg';
import arrow from '../../../assets/login-imgContainer3.svg';
import chevron from '../../../assets/login-imgContainer4.svg';

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const feedback = useAuthForm(form.setError, ['email', 'password']);
  const [showVerificationGuidance, setShowVerificationGuidance] =
    useState(false);
  const state = location.state as { from?: unknown; verified?: boolean } | null;
  const submit = form.handleSubmit(async (input) => {
    feedback.clearError();
    setShowVerificationGuidance(false);
    try {
      const user = await auth.login(input);
      navigate(safeDestination(state?.from, user.role), { replace: true });
    } catch (error) {
      const problem = toApiError(error);
      // Login deliberately gives the same 401 for invalid or unavailable accounts,
      // including unverified accounts. Never infer that verification is required.
      setShowVerificationGuidance(problem.status === 401);
      feedback.handleError(problem);
    }
  });
  return (
    <AuthLayout>
      <header className="auth-heading">
        <h1>Sign in to FixFlow</h1>
        <p>
          Enter your university credentials. Your workspace role is determined
          automatically from your account.
        </p>
      </header>
      {auth.expired && (
        <Alert>
          Your session expired or is no longer available. Please sign in again.
        </Alert>
      )}
      {state?.verified && (
        <Alert success>Email verified. You may now sign in.</Alert>
      )}
      <form className="card auth-form" onSubmit={submit} noValidate>
        <fieldset disabled={form.formState.isSubmitting}>
          <FormField
            id="email"
            label="University or account email"
            error={form.formState.errors.email?.message}
          >
            <Input
              {...form.register('email')}
              type="email"
              autoComplete="username"
              className="email-input"
            />
          </FormField>
          <img
            src={emailIcon}
            className="email-decoration"
            width="18"
            height="18"
            alt=""
            aria-hidden="true"
          />
          <FormField
            id="password"
            label="Password"
            error={form.formState.errors.password?.message}
          >
            <PasswordInput
              {...form.register('password')}
              autoComplete="current-password"
            />
          </FormField>
          {feedback.error && (
            <Alert>
              {feedback.error}
              {showVerificationGuidance &&
                ' If you have not verified your email, use the verification link below.'}
            </Alert>
          )}
          <Button
            className="w-full"
            type="submit"
            disabled={form.formState.isSubmitting || feedback.retrySeconds > 0}
          >
            {form.formState.isSubmitting ? (
              <Spinner label="Signing in" />
            ) : feedback.retrySeconds ? (
              `Try again in ${feedback.retrySeconds}s`
            ) : (
              <>
                Sign In
                <img src={arrow} width="18" height="18" alt="" />
              </>
            )}
          </Button>
        </fieldset>
        <div className="form-divider">
          <span>New student or campus staff?</span>
          <Link to="/register">
            Create Reporter Account
            <img src={chevron} width="16" height="16" alt="" />
          </Link>
        </div>
      </form>
      <div className="auth-footer">
        <span>Facilities Operations · Campus IT</span>
        <Link to="/verify-email">Verify email</Link>
      </div>
    </AuthLayout>
  );
}
