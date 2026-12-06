import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AuthLayout } from '../../../components/layout/auth-layout';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Alert, Spinner } from '../../../components/ui/feedback';
import { FormField } from '../components/form-field';
import {
  verificationSchema,
  emailSchema,
  type VerificationValues,
} from '../schemas/auth-schemas';
import { useAuthForm } from '../hooks/use-auth-form';
import { authApi } from '../api/auth-api';
import { config } from '../../../lib/config';
import back from '../../../assets/verification-imgContainer.svg';
export function VerifyPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as {
    email?: string;
    message?: string;
    resendAt?: number;
  } | null;
  const form = useForm<VerificationValues>({
    resolver: zodResolver(verificationSchema),
    defaultValues: { email: state?.email || '', otp: '' },
  });
  const feedback = useAuthForm(form.setError, ['email', 'otp']);
  const [message, setMessage] = useState(
    state?.message ||
      'Enter the six-digit code from your verification email. Invited technicians can verify here too.',
  );
  const [resendAt, setResendAt] = useState(state?.resendAt || 0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (resendAt <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const cooldown = Math.max(
    0,
    Math.ceil((resendAt - now) / 1000),
    feedback.retrySeconds,
  );
  const resend = useMutation({
    mutationFn: (email: string) => authApi.resend(email),
    onSuccess: (result) => {
      setMessage(result.message);
      setNow(Date.now());
      setResendAt(Date.now() + config.resendCooldown * 1000);
      form.setValue('otp', '');
      toast.success('Verification email requested');
    },
    onError: feedback.handleError,
  });
  const submit = form.handleSubmit(async (input) => {
    feedback.clearError();
    try {
      await authApi.verify(input);
      form.reset();
      navigate('/login', { replace: true, state: { verified: true } });
    } catch (error) {
      feedback.handleError(error);
    }
  });
  function requestCode() {
    if (resend.isPending || form.formState.isSubmitting || cooldown) return;
    feedback.clearError();
    const email = emailSchema.safeParse(form.getValues('email'));
    if (!email.success) {
      form.setError('email', {
        message: 'Enter a valid email address before requesting a code.',
      });
      return;
    }
    form.clearErrors('email');
    resend.mutate(email.data);
  }
  return (
    <AuthLayout mode="verification">
      <header className="auth-heading">
        <h1>Verify your university email</h1>
        <p>{message}</p>
      </header>
      <form className="card auth-form" onSubmit={submit} noValidate>
        <fieldset disabled={form.formState.isSubmitting || resend.isPending}>
          <FormField
            id="email"
            label="University or account email"
            error={form.formState.errors.email?.message}
          >
            <Input
              {...form.register('email')}
              type="email"
              autoComplete="email"
            />
          </FormField>
          <FormField
            id="otp"
            label="Verification code"
            error={form.formState.errors.otp?.message}
            hint="Use the latest code. Invalid, expired or exhausted codes cannot be used; request a new code if needed."
          >
            <Input
              {...form.register('otp')}
              className="otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text').trim();
                if (/^[0-9]{6}$/.test(pasted)) {
                  event.preventDefault();
                  form.setValue('otp', pasted, { shouldValidate: true });
                }
              }}
            />
          </FormField>
          {feedback.error && <Alert>{feedback.error}</Alert>}
          <Button
            type="submit"
            className="w-full"
            disabled={
              form.formState.isSubmitting ||
              resend.isPending ||
              feedback.retrySeconds > 0
            }
          >
            {form.formState.isSubmitting ? (
              <Spinner label="Verifying email" />
            ) : (
              'Verify email'
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={
              cooldown > 0 || resend.isPending || form.formState.isSubmitting
            }
            onClick={requestCode}
          >
            {resend.isPending ? (
              <Spinner label="Requesting code" />
            ) : cooldown ? (
              `Resend code in ${cooldown}s`
            ) : (
              'Resend code'
            )}
          </Button>
        </fieldset>
        <p className="hint">
          Already registered? Request a new code here. Requests for ineligible
          accounts receive the same response for your privacy.
        </p>
      </form>
      <Link className="back-link" to="/login">
        <img src={back} width="18" height="18" alt="" />
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
