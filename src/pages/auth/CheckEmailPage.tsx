import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button, Icon } from '../../components/ui';
import { AuthLayout } from '../../components/auth/AuthLayout';
import { requestPasswordReset } from '../../lib/auth';
import { AuthCard, BackToSignIn } from './AuthCard';

function formatCountdown(seconds: number) {
  const mins = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = (seconds % 60)
    .toString()
    .padStart(2, '0');
  return `${mins}:${secs}`;
}

export function CheckEmailPage() {
  const location = useLocation();
  const state = location.state as { email?: string } | null;
  const queryEmail = new URLSearchParams(location.search).get('email');
  const email = state?.email ?? queryEmail ?? '';
  const emailLabel = email || 'that email';

  const [seconds, setSeconds] = useState(42);
  const [sending, setSending] = useState(false);
  const [resendError, setResendError] = useState<string>();

  useEffect(() => {
    if (seconds === 0) return;

    const timer = window.setTimeout(() => {
      setSeconds((value) => Math.max(0, value - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [seconds]);

  async function resend() {
    if (!email) {
      setResendError('Go back and enter your work email first.');
      return;
    }

    setSending(true);
    setResendError(undefined);
    const result = await requestPasswordReset(email);
    setSending(false);

    if (!result.ok) {
      setResendError(result.message);
      return;
    }

    setSeconds(42);
  }

  return (
    <AuthLayout
      pageTitle="Check your email"
      heroTitle="Check your inbox."
      heroSubtitle={`If ${emailLabel} matches an account, the link is on its way. Open it to choose a new password.`}
    >
      <AuthCard
        eyebrow="Check your inbox"
        title="We've sent you a reset link"
        description={`If ${emailLabel} matches an account, the link is on its way. Open it to choose a new password.`}
        mobileEyebrow="Check your inbox"
        mobileTitle="We've sent a reset link"
      >
        <div className="flex gap-3 rounded-md border border-line bg-canvas p-3.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-sm bg-brand-soft text-accent">
            <Icon name="clock" size={16} />
          </div>
          <div className="flex flex-col gap-0.5">
            <p className="text-label-s text-ink">Didn&rsquo;t get the email?</p>
            <p className="text-caption text-muted">
              Check your spam folder.{' '}
              {seconds > 0
                ? `You can resend in ${formatCountdown(seconds)}.`
                : 'You can resend now.'}
            </p>
          </div>
        </div>

        {resendError && (
          <div role="alert" className="flex gap-3 rounded-md border border-danger bg-surface p-3.5">
            <span className="flex size-5 shrink-0 items-center justify-center text-danger">
              <Icon name="alert" size={18} />
            </span>
            <p className="text-caption text-muted">{resendError}</p>
          </div>
        )}

        <div className="flex flex-col gap-3">
          <Button
            variant="secondary"
            className="w-full lg:h-[52px]"
            disabled={seconds > 0 || sending}
            onClick={() => void resend()}
          >
            {sending ? 'Sending link...' : 'Resend link'}
          </Button>
          <BackToSignIn />
        </div>

        <p className="text-caption text-faint">
          Still stuck? Contact{' '}
          <a
            href="mailto:support@capacityconnect.co.in"
            className="transition-colors hover:text-brand"
          >
            support@capacityconnect.co.in
          </a>
        </p>
      </AuthCard>
    </AuthLayout>
  );
}
