import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '../../../components/layout/auth-layout';
import { Button } from '../../../components/ui/button';
import { Input, PasswordInput } from '../../../components/ui/input';
import { Alert, Badge, Spinner } from '../../../components/ui/feedback';
import { FormField } from '../components/form-field';
import {
  registrationSchema,
  type RegistrationValues,
} from '../schemas/auth-schemas';
import { useAuthForm } from '../hooks/use-auth-form';
import { authApi } from '../api/auth-api';
import { config } from '../../../lib/config';
import check from '../../../assets/registration-imgContainer2.svg';
import emailIcon from '../../../assets/registration-imgContainer1.svg';
import chevron from '../../../assets/registration-imgContainer3.svg';
export function RegisterPage() {
  const navigate = useNavigate();
  const form = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      fullName: '',
      email: '',
      studentStaffId: '',
      department: '',
      password: '',
      confirmPassword: '',
    },
  });
  const password = useWatch({ control: form.control, name: 'password' });
  const feedback = useAuthForm(form.setError, [
    'fullName',
    'email',
    'studentStaffId',
    'department',
    'password',
    'confirmPassword',
  ]);
  const submit = form.handleSubmit(async (values) => {
    const { fullName, email, studentStaffId, department, password } = values;
    const input = { fullName, email, studentStaffId, department, password };
    feedback.clearError();
    try {
      const result = await authApi.register(input);
      form.reset();
      navigate('/verify-email', {
        state: {
          email: input.email,
          message: result.message,
          resendAt: Date.now() + config.resendCooldown * 1000,
        },
      });
    } catch (error) {
      feedback.handleError(error);
    }
  });
  return (
    <AuthLayout mode="registration">
      <header className="auth-heading">
        <Badge>REPORTER ACCOUNT</Badge>
        <h1>Create your account</h1>
        <p>
          Register with your official university email to verify your campus
          identity.
        </p>
      </header>
      <form className="card auth-form" onSubmit={submit} noValidate>
        <fieldset disabled={form.formState.isSubmitting}>
          <FormField
            id="fullName"
            label="Full name"
            error={form.formState.errors.fullName?.message}
          >
            <Input
              {...form.register('fullName')}
              autoComplete="name"
              maxLength={150}
            />
          </FormField>
          <FormField
            id="email"
            label="University email address"
            error={form.formState.errors.email?.message}
            hint={
              config.universityDomains.length
                ? `Approved domains: ${config.universityDomains.join(', ')}`
                : 'Use your official university email. The university validates approved domains.'
            }
          >
            <Input
              {...form.register('email')}
              type="email"
              autoComplete="email"
              maxLength={255}
              className="with-icon"
              style={{
                backgroundImage: `url(${emailIcon})`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: '12px center',
                backgroundSize: '18px 18px',
              }}
            />
          </FormField>
          <div className="form-grid">
            <FormField
              id="studentStaffId"
              label="Student / staff ID"
              error={form.formState.errors.studentStaffId?.message}
            >
              <Input {...form.register('studentStaffId')} maxLength={50} />
            </FormField>
            <FormField
              id="department"
              label="Department"
              error={form.formState.errors.department?.message}
            >
              <Input {...form.register('department')} maxLength={100} />
            </FormField>
          </div>
          <div className="form-grid">
            <FormField
              id="password"
              label="Password"
              error={form.formState.errors.password?.message}
            >
              <PasswordInput
                {...form.register('password')}
                autoComplete="new-password"
              />
            </FormField>
            <FormField
              id="confirmPassword"
              label="Confirm password"
              error={form.formState.errors.confirmPassword?.message}
            >
              <PasswordInput
                {...form.register('confirmPassword')}
                autoComplete="new-password"
              />
            </FormField>
          </div>
          <div className="password-requirements">
            <strong>Password requirements</strong>
            <p>
              {password.length >= 12 && password.length <= 72 && (
                <img src={check} width="16" height="16" alt="Met:" />
              )}
              12–72 characters
            </p>
            <p>
              {password.length > 0 &&
                new TextEncoder().encode(password).length <= 72 && (
                  <img src={check} width="16" height="16" alt="Met:" />
                )}
              At most 72 UTF-8 bytes
            </p>
          </div>
          {feedback.error && <Alert>{feedback.error}</Alert>}
          <Button
            type="submit"
            className="w-full"
            disabled={form.formState.isSubmitting || feedback.retrySeconds > 0}
          >
            {form.formState.isSubmitting ? (
              <Spinner label="Creating account" />
            ) : feedback.retrySeconds ? (
              `Try again in ${feedback.retrySeconds}s`
            ) : (
              'Create Reporter Account'
            )}
          </Button>
        </fieldset>
        <div className="form-divider">
          <span>Already have an account?</span>
          <Link to="/login">
            Sign in to existing account
            <img src={chevron} width="16" height="16" alt="" />
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
