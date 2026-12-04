import { useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { cx } from '../../lib/cx';
import { AuthCard, BackToSignIn } from './AuthCard';

type Strength = {
  score: number;
  label: string;
  tone: string;
  bar: string;
};

function getStrength(value: string): Strength {
  if (!value) {
    return { score: 0, label: 'Enter a password', tone: 'text-faint', bar: 'bg-line' };
  }

  let points = 0;
  if (value.length >= 10) points += 1;
  if (/\d/.test(value)) points += 1;
  if (/[^A-Za-z0-9]/.test(value)) points += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) points += 1;

  if (points <= 1) {
    return { score: 1, label: 'Weak', tone: 'text-danger', bar: 'bg-danger' };
  }
  if (points === 2) {
    return { score: 2, label: 'Fair', tone: 'text-warning', bar: 'bg-warning' };
  }
  if (points === 3) {
    return { score: 3, label: 'Good', tone: 'text-success', bar: 'bg-success' };
  }
  return { score: 4, label: 'Strong', tone: 'text-success', bar: 'bg-success' };
}

function validatePassword(value: string) {
  if (!value) return 'Enter a new password.';
  if (value.length < 10) return 'Use at least 10 characters.';
  if (!/\d/.test(value)) return 'Include at least one number.';
  if (!/[^A-Za-z0-9]/.test(value)) return 'Include at least one symbol.';
  return undefined;
}

export function SetNewPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState<string>();
  const [confirmError, setConfirmError] = useState<string>();

  const strength = getStrength(password);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextPasswordError = validatePassword(password);
    const nextConfirmError = !confirmPassword
      ? 'Confirm your new password.'
      : confirmPassword !== password
        ? 'Passwords do not match.'
        : undefined;

    setPasswordError(nextPasswordError);
    setConfirmError(nextConfirmError);

    if (nextPasswordError || nextConfirmError) return;

    navigate('/auth/sign-in', { replace: true });
  }

  return (
    <AuthLayout
      pageTitle="Choose a new password"
      heroTitle="Choose a new password"
      heroSubtitle="Your new password must be different from the one you used before."
    >
      <AuthCard
        eyebrow="Secure your account"
        title="Choose a new password"
        description="Your new password must be different from the one you used before."
        mobileEyebrow="Secure your account"
        mobileTitle="Set your new password"
      >
        <form className="contents" onSubmit={handleSubmit} noValidate>
          <div className="flex flex-col gap-4">
            <Input
              label="New password"
              type={showPassword ? 'text' : 'password'}
              name="new-password"
              autoComplete="new-password"
              autoFocus
              value={password}
              error={passwordError}
              helperText="10+ characters with a number and a symbol."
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
                setPasswordError(undefined);
                setConfirmError(undefined);
              }}
            />

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-caption text-muted">Password strength</span>
                <span className={cx('text-label-s', strength.tone)}>
                  {strength.label}
                </span>
              </div>
              <div className="flex gap-1">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={cx(
                      'h-1 flex-1 rounded-pill',
                      index < strength.score ? strength.bar : 'bg-line',
                    )}
                  />
                ))}
              </div>
            </div>

            <Input
              label="Confirm password"
              type={showConfirm ? 'text' : 'password'}
              name="confirm-password"
              autoComplete="new-password"
              value={confirmPassword}
              error={confirmError}
              labelAction={
                <button
                  type="button"
                  className="text-label-s text-brand transition-colors hover:text-accent-hover"
                  onClick={() => setShowConfirm((visible) => !visible)}
                >
                  {showConfirm ? 'Hide' : 'Show'}
                </button>
              }
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                setConfirmError(undefined);
              }}
            />
          </div>

          <div className="flex flex-col gap-3">
            <Button type="submit" className="w-full">
              Update password
            </Button>
            <BackToSignIn />
          </div>
        </form>

        <p className="text-caption text-faint">
          You&rsquo;ll be signed out of all other devices.
        </p>
      </AuthCard>
    </AuthLayout>
  );
}
