import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import { getUnreadCount, subscribeToNotifications } from '../../lib/notifications';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type MobileHeaderProps = {
  config: RoleConfig;
  className?: string;
};

/** 56px mobile header: compact wordmark, live notifications, and sign-out. */
export function MobileHeader({ config, className }: MobileHeaderProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function refreshUnread() {
      try {
        const count = await getUnreadCount();
        if (!cancelled) setUnreadCount(count);
      } catch (error) {
        console.error('[MobileHeader] Could not load unread notifications', error);
      }
    }

    void refreshUnread();
    const unsubscribe = subscribeToNotifications(
      (notification) => {
        if (!notification.read_at) {
          setUnreadCount((count) => count + 1);
        }
      },
      (notification) => {
        if (notification.read_at) {
          setUnreadCount((count) => Math.max(0, count - 1));
        }
      },
      'notifications-mobile-header',
    );
    window.addEventListener('focus', refreshUnread);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('focus', refreshUnread);
    };
  }, [pathname]);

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
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white p-1 overflow-hidden shadow-xs">
        <img
          src="/brand/cc-logo.png"
          alt="Capacity Connect"
          className="size-full object-contain"
        />
      </div>
      <span className="ml-2 flex min-w-0 flex-col">
        <span className="truncate text-label-s text-ink">CAPACITY CONNECT</span>
        <span className="truncate text-[10px] text-accent uppercase">
          Skills That Compound
        </span>
      </span>
      <span className="sr-only">{config.workspace}</span>
      <span className="flex-1" />
      <button
        type="button"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : 'Notifications'
        }
        onClick={handleNotifications}
        className="relative flex size-10 items-center justify-center rounded-md text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white"
            aria-hidden="true"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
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
