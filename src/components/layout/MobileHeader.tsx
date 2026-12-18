import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import { getNotifications, getUnreadCount, subscribeToNotifications } from '../../lib/notifications';
import type { RoleConfig } from '../../lib/navigation';
import { AppSearch } from '../search/AppSearch';
import { Icon } from '../ui';

export type MobileHeaderProps = {
  config: RoleConfig;
  userId?: string;
  className?: string;
};

/** 56px mobile header: compact wordmark, live notifications, and sign-out. */
export function MobileHeader({ config, userId = '', className }: MobileHeaderProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Awaited<ReturnType<typeof getNotifications>>>([]);
  const popoverRef = useRef<HTMLDivElement>(null);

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
    void getNotifications({ limit: 20 }).then(setNotifications).catch(() => setNotifications([]));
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

  useEffect(() => {
    if (!notificationsOpen) return;
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Element;
      if (target.closest('[aria-label^="Notifications"]')) return;
      if (popoverRef.current && !popoverRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setNotificationsOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [notificationsOpen]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    navigate('/auth/sign-in', { replace: true });
    setSigningOut(false);
  }

  function handleNotifications() {
    setNotificationsOpen((open) => !open);
  }

  return (
    <header
      className={cx(
        'relative flex h-14 items-center gap-2 border-b border-line bg-surface px-5',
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
      <AppSearch role={config.role} userId={userId} id="mobile-app-search" compact />
      <button
        type="button"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : 'Notifications'
        }
        onClick={handleNotifications}
        aria-expanded={notificationsOpen}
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
      {notificationsOpen && (
        <div
          ref={popoverRef}
          role="menu"
          className="absolute right-4 top-full z-50 mt-2 max-h-[60vh] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-xl animate-in fade-in-0 duration-150"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-label-m font-semibold">Notifications</p>
            <button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications" className="text-muted">
              <Icon name="x" size={16} />
            </button>
          </div>
          <div className="max-h-[45vh] overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-6 text-center">
                <p className="text-body-s text-muted">No notifications yet</p>
                <p className="mt-1 text-caption text-muted">You are all caught up — no notifications right now.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {notifications.map((n) => (
                  <li key={n.id} className="p-3">
                    <p className="text-label-s text-ink">{n.title}</p>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-caption text-muted">{n.body}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={() => { setNotificationsOpen(false); navigate(`/${config.role}/notifications`); }}
            className="w-full border-t border-line px-4 py-3 text-center text-body-s text-accent"
          >
            View all notifications
          </button>
        </div>
      )}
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
