import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type MobileHeaderProps = {
  config: RoleConfig;
  className?: string;
};

/** 56px mobile header: compact wordmark, notifications, and sign-out. */
export function MobileHeader({ config, className }: MobileHeaderProps) {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    navigate('/auth/sign-in', { replace: true });
    setSigningOut(false);
  }

  function handleNotifications() {
    navigate(`/${config.role}/notifications`);
  }

  return (
    <header
      className={cx(
        'flex h-14 items-center gap-2 border-b border-line bg-surface px-5',
        className,
      )}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-white p-1 shadow-xs">
        <img
          src="/brand/cc-logo.png"
          alt="Capacity Connect"
          className="size-full object-contain"
        />
      </div>
      <span className="flex flex-col ml-2 min-w-0">
        <span className="text-label-s text-ink truncate">CAPACITY CONNECT</span>
        <span className="text-[10px] text-accent uppercase truncate">Skills That Compound</span>
      </span>
      <span className="sr-only">{config.workspace}</span>
      <span className="flex-1" />
      <button
        type="button"
        aria-label="Notifications"
        onClick={handleNotifications}
        className="flex size-10 items-center justify-center rounded-md text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon name="bell" size={20} />
      </button>
      <button
        type="button"
        aria-label="Sign out"
        onClick={handleSignOut}
        disabled={signingOut}
        className="-mr-2.5 flex size-10 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-ink focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
      >
        <Icon name="logout" size={20} />
      </button>
    </header>
  );
}