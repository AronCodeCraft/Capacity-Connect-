import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Icon, Input } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { requestPasswordReset } from '../../lib/auth';
import { AuthCard, BackToSignIn } from './AuthCard';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();
  const [resetError, setResetError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextError = !email.trim()
      ? 'Enter your work email.'
      : !emailPattern.test(email)
        ? 'Enter a valid email address.'
        : undefined;

    setEmailError(nextError);
    if (nextError) return;

    setSubmitting(true);
    setResetError(undefined);
    const result = await requestPasswordReset(email);
    setSubmitting(false);

    if (!result.ok) {
      setResetError(result.message);
      return;
    }

    navigate('/auth/check-email', { state: { email: email.trim() } });
  }

  return (
    <AuthLayout
      pageTitle="Reset password"
      heroTitle="Forgot your password?"
      heroSubtitle="Enter the work email linked to your account and we'll send you a link to reset it."
    >
      <AuthCard
        eyebrow="Password reset"
        title="Forgot your password?"
        description="Enter the work email linked to your account and we'll send you a link to reset it."
        mobileEyebrow="Password reset"
        mobileTitle="Send a reset link"
      >
        {resetError && (
          <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
            <span className="flex size-5 shrink-0 items-center justify-center text-danger">
              <Icon name="alert" size={18} />
            </span>
            <div className="flex flex-col gap-0.5">
              <p className="text-label-s text-ink">Could not send the link</p>
              <p className="text-caption text-muted">{resetError}</p>
            </div>
          </div>
        )}

        <form className="contents" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <Input
            label="Work email"
            type="email"
            name="email"
            autoComplete="email"
            autoFocus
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
              setEmailError(undefined);
              setResetError(undefined);
            }}
          />

          <div className="flex flex-col gap-3">
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'Sending link...' : 'Send reset link'}
            </Button>
            <BackToSignIn />
          </div>
        </form>

        <p className="text-caption text-faint">
          Reset links expire after 30 minutes for security.
        </p>
      </AuthCard>
    </AuthLayout>
  );
}
