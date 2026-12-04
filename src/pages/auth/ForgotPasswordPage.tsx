import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { AuthCard, BackToSignIn } from './AuthCard';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string>();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextError = !email.trim()
      ? 'Enter your work email.'
      : !emailPattern.test(email)
        ? 'Enter a valid email address.'
        : undefined;

    setEmailError(nextError);
    if (nextError) return;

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
        <form className="contents" onSubmit={handleSubmit} noValidate>
          <Input
            label="Work email"
            type="email"
            name="email"
            autoComplete="email"
            autoFocus
            placeholder="you@capacityconnect.co.uk"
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
            }}
          />

          <div className="flex flex-col gap-3">
            <Button type="submit" className="w-full">
              Send reset link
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
