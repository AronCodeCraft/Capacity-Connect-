import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Icon, Input } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { signIn, signInWithMicrosoft } from '../../lib/auth';
import { cx } from '../../lib/cx';
import { AuthCard, AuthLink } from './AuthCard';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignInPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [formError, setFormError] = useState(false);
  const [ssoError, setSsoError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [accessMessage, setAccessMessage] = useState<string | undefined>(
    searchParams.get('reason') === 'deactivated'
      ? 'This account has been deactivated. Contact your administrator if you think this is a mistake.'
      : undefined,
  );

  function clearErrors() {
    setEmailError(undefined);
    setPasswordError(undefined);
    setFormError(false);
    setSsoError(undefined);
    setAccessMessage(undefined);
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(false);

    const nextEmailError = !email.trim()
      ? 'Enter your work email.'
      : !emailPattern.test(email)
        ? 'Enter a valid email address.'
        : undefined;
    const nextPasswordError = !password
      ? 'Enter your password.'
      : password.length < 10
        ? 'Password must be at least 10 characters.'
        : undefined;

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (!result.ok) {
      if (result.reason === 'account-deactivated') {
        setAccessMessage(
          'This account has been deactivated. Contact your administrator if you think this is a mistake.',
        );
        return;
      }

      setFormError(true);
      switch (result.reason) {
        case 'invalid-credentials':
          setPasswordError('Incorrect password. Try again or reset it.');
          break;
        case 'email-not-confirmed':
          setPasswordError('Please confirm your email before signing in.');
          break;
        case 'missing-profile':
        case 'invalid-role':
        case 'config-error':
        case 'unknown':
          setFormError(true);
          break;
      }
      return;
    }

    navigate(`/${result.role}`, { replace: true });
  };

  const handleMicrosoftSignIn = async () => {
    setSsoError(undefined);
    const result = await signInWithMicrosoft();
    if (!result.ok) {
      setSsoError(
        result.message ??
          'Microsoft sign-in is not enabled for this workspace. Use your work email and password instead.',
      );
    }
  };

  return (
    <AuthLayout
      pageTitle="Sign in"
      heroTitle="Welcome back."
      heroSubtitle="Sign in to keep your learning on track."
    >
      <AuthCard
        eyebrow="Welcome back"
        title="Sign in to your workspace"
        description="Use the work email your administrator set up for you."
        mobileEyebrow="Sign in"
        mobileTitle="Use your work account"
      >
        {accessMessage && (
          <div
            role="alert"
            className="flex gap-3 rounded-md border border-warning bg-surface p-3.5"
          >
            <span className="flex size-5 shrink-0 items-center justify-center text-warning">
              <Icon name="alert" size={18} />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-label-s text-ink">Access unavailable</p>
              <p className="text-caption text-muted">{accessMessage}</p>
            </div>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="flex gap-3 rounded-md border border-danger bg-surface p-3.5"
          >
            <span className="flex size-5 shrink-0 items-center justify-center text-danger">
              <Icon name="alert" size={18} />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-label-s text-ink">
                We couldn&rsquo;t sign you in
              </p>
              <p className="text-caption text-muted">
                Check your email and password, then try again.
              </p>
            </div>
          </div>
        )}

        <form className="contents" onSubmit={handleSubmit} noValidate>
          <Input
            label="Work email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@capacityconnect.co.in"
            value={email}
            error={emailError}
            helperText={
              <>
                <span className="lg:hidden">We will never share your email</span>
                <span className="hidden lg:inline">
                  Use your organisation email
                </span>
              </>
            }
            onChange={(event) => {
              setEmail(event.target.value);
              clearErrors();
            }}
          />

          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            value={password}
            error={passwordError}
            helperText={formError ? undefined : 'At least 10 characters'}
            labelAction={
              <button
                type="button"
                className="text-label-s text-brand transition-colors hover:text-accent-hover"
                onClick={() => setShowPassword((visible) => !visible)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            }
            onChange={(event) => {
              setPassword(event.target.value);
              clearErrors();
            }}
          />

          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-caption text-muted lg:text-body-s">
              <input
                type="checkbox"
                name="remember"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
                className="peer sr-only"
              />
              <span
                className={cx(
                  'flex size-4 items-center justify-center rounded-xs border transition-colors lg:size-[18px]',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
                  remember
                    ? 'border-brand bg-brand text-inverse'
                    : 'border-line-strong bg-surface',
                )}
              >
                <Icon
                  name="check"
                  size={12}
                  strokeWidth={3}
                  className={remember ? 'opacity-100' : 'opacity-0'}
                />
              </span>
              Keep me signed in
            </label>
          </div>

          <AuthLink to="/auth/forgot-password">Forgot password?</AuthLink>

          <div className="flex flex-col gap-3.5">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>

            {!formError && (
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-line" />
                <span className="text-caption text-faint uppercase">OR</span>
                <span className="h-px flex-1 bg-line" />
              </div>
            )}

            <Button
              type="button"
              variant="secondary"
              className="w-full lg:h-[52px]"
              onClick={() => void handleMicrosoftSignIn()}
            >
              Continue with Microsoft
            </Button>

            {ssoError && (
              <p role="alert" className="text-caption text-muted">
                {ssoError}
              </p>
            )}
          </div>
        </form>

        {!formError && (
          <p className="text-caption text-faint">
            <span className="lg:hidden">
              New here? Ask your administrator to invite you.
            </span>
            <span className="hidden lg:inline">
              No account yet? Ask your administrator to invite you.
            </span>
          </p>
        )}
      </AuthCard>
    </AuthLayout>
  );
}