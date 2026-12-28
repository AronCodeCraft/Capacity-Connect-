import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Icon, Input } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { signIn, signInWithMicrosoft } from '../../lib/auth';
import { useAuth } from '../../lib/authContext';
import { AuthCard, AuthLink } from './AuthCard';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type FormAlert = {
  title: string;
  message: string;
  tone: 'danger' | 'warning' | 'success';
  detail?: string;
} | null;

export function SignInPage() {
  const navigate = useNavigate();
  const { prime } = useAuth();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [passwordError, setPasswordError] = useState<string>();
  const [formAlert, setFormAlert] = useState<FormAlert>(
    searchParams.get('reset') === 'success'
      ? {
          title: 'Password updated',
          message: 'Sign in with your new password.',
          tone: 'success',
        }
      : null,
  );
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
    setFormAlert(null);
    setSsoError(undefined);
    setAccessMessage(undefined);
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormAlert(null);

    const nextEmailError = !email.trim()
      ? 'Enter your work email.'
      : !emailPattern.test(email)
        ? 'Enter a valid email address.'
        : undefined;
    // Do not enforce a length rule here: administrator-generated passwords
    // can be shorter than the self-service reset minimum, and Supabase is the
    // authority on whether a password is valid.
    const nextPasswordError = !password ? 'Enter your password.' : undefined;

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) return;

    setSubmitting(true);
    const result = await signIn(email, password);

    if (!result.ok) {
      setSubmitting(false);

      switch (result.reason) {
        case 'invalid-credentials':
          setFormAlert({
            title: "We couldn't sign you in",
            message: 'The email or password is incorrect. Check your details and try again.',
            detail: result.message,
            tone: 'danger',
          });
          setPasswordError('Incorrect email or password.');
          break;
        case 'email-not-confirmed':
          setFormAlert({
            title: 'Confirm your email first',
            message: 'Your account exists, but the email address has not been confirmed yet. Check your inbox or contact your administrator.',
            detail: result.message,
            tone: 'warning',
          });
          break;
        case 'account-deactivated':
          setAccessMessage('This account has been deactivated. Contact your administrator if you think this is a mistake.');
          break;
        case 'missing-profile':
          setFormAlert({
            title: 'Account profile missing',
            message: 'You signed in, but no profile was found for this account. Please contact your administrator to set up your access.',
            tone: 'warning',
          });
          break;
        case 'invalid-role':
          setFormAlert({
            title: 'Account role is invalid',
            message: 'Your account role is not configured correctly. Please contact your administrator.',
            tone: 'warning',
          });
          break;
        case 'profile-error':
          console.error('[sign-in] Profile load error:', result.message);
          setFormAlert({
            title: "We couldn't load your account",
            message: 'You were signed in, but your profile could not be loaded. Please try again. If this continues, contact your administrator.',
            detail: result.message,
            tone: 'warning',
          });
          break;
        case 'config-error':
          console.error('[sign-in] Config error:', result.message);
          setFormAlert({
            title: 'Sign-in is not configured',
            message: 'This app is missing its authentication configuration. Please contact support.',
            detail: result.message,
            tone: 'danger',
          });
          break;
        case 'unknown':
          console.error('[sign-in] Unknown sign-in error:', result.message);
          setFormAlert({
            title: "We couldn't sign you in",
            message: 'Something went wrong while signing you in. Please try again.',
            detail: result.message,
            tone: 'danger',
          });
          break;
      }
      return;
    }

    // Prime shared auth context immediately (no extra getSession/profile round-trip).
    prime(result.profile);
    setSubmitting(false);
    navigate(`/${result.profile.role}`, { replace: true });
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

        {formAlert && (
          <div
            role="alert"
            className={`flex gap-3 rounded-md border bg-surface p-3.5 ${
              formAlert.tone === 'warning'
                ? 'border-warning'
                : formAlert.tone === 'success'
                  ? 'border-success'
                  : 'border-danger'
            }`}
          >
            <span className={`flex size-5 shrink-0 items-center justify-center ${
              formAlert.tone === 'warning'
                ? 'text-warning'
                : formAlert.tone === 'success'
                  ? 'text-success'
                  : 'text-danger'
            }`}>
              <Icon name={formAlert.tone === 'success' ? 'check' : 'alert'} size={18} />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-label-s text-ink">{formAlert.title}</p>
              <p className="text-caption text-muted">{formAlert.message}</p>
              {formAlert.detail && (
                <p className="text-caption text-faint">Provider detail: {formAlert.detail}</p>
              )}
            </div>
          </div>
        )}

        <form className="contents" onSubmit={(e) => void handleSubmit(e)} noValidate>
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
                <span className="hidden lg:inline">Use your organisation email</span>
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
            helperText={passwordError ? undefined : 'Use the password your administrator gave you.'}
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
            <p className="text-caption text-muted">You&apos;ll stay signed in on this tab.</p>
            <AuthLink to="/auth/forgot-password">Forgot password?</AuthLink>
          </div>

          <div className="flex flex-col gap-3.5">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </Button>

            {!formAlert && (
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

        {!formAlert && (
          <p className="text-caption text-faint">
            <span className="lg:hidden">New here? Ask your administrator to invite you.</span>
            <span className="hidden lg:inline">No account yet? Ask your administrator to invite you.</span>
          </p>
        )}
      </AuthCard>
    </AuthLayout>
  );
}
