import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { Icon } from '../../components/ui';

export type AuthHeadingProps = {
  eyebrow: string;
  title: string;
  description: string;
};

/** Eyebrow + H1 + supporting copy, as used at the top of every auth card. */
export function AuthHeading({ eyebrow, title, description }: AuthHeadingProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-eyebrow text-brand uppercase">{eyebrow}</p>
      <h1 className="text-h1 text-ink">{title}</h1>
      <p className="text-body-m text-muted">{description}</p>
    </div>
  );
}

export type AuthCardProps = AuthHeadingProps & {
  /** Mobile-only eyebrow. Falls back to the desktop eyebrow. */
  mobileEyebrow?: string;
  /** Mobile-only title. Falls back to the desktop title. */
  mobileTitle?: string;
  children: ReactNode;
  className?: string;
};

/**
 * 420px auth card.
 *
 * Desktop: bordered surface card with 36px padding.
 * Mobile: flat sheet on the canvas with 24px gutters and an H2 heading.
 */
export function AuthCard({
  eyebrow,
  title,
  description,
  mobileEyebrow,
  mobileTitle,
  children,
  className,
}: AuthCardProps) {
  return (
    <section
      className={cx(
        'mx-auto w-full max-w-[420px] px-6 py-6 lg:rounded-xl lg:border lg:border-line lg:bg-surface lg:p-9',
        className,
      )}
    >
      <div className="flex flex-col gap-4 lg:gap-[22px]">
        <div className="hidden lg:block">
          <AuthHeading
            eyebrow={eyebrow}
            title={title}
            description={description}
          />
        </div>

        <div className="flex flex-col gap-1 lg:hidden">
          <p className="text-eyebrow text-brand uppercase">
            {mobileEyebrow ?? eyebrow}
          </p>
          <h2 className="text-h2 text-ink">{mobileTitle ?? title}</h2>
        </div>

        {children}
      </div>
    </section>
  );
}

/** 12px brand link used for “Forgot password?” and inline actions. */
export function AuthLink({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cx(
        'text-label-s text-brand transition-colors hover:text-accent-hover',
        className,
      )}
    >
      {children}
    </Link>
  );
}

/** Back link used by forgot password, check email and reset password. */
export function BackToSignIn() {
  return (
    <Link
      to="/auth/sign-in"
      className="flex items-center gap-1.5 text-label-s text-brand transition-colors hover:text-accent-hover"
    >
      <Icon name="arrowRight" size={16} />
      Back to sign in
    </Link>
  );
}
