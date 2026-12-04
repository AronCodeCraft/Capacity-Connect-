import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { getNavItem, roles } from '../../lib/navigation';
import type { Role } from '../../lib/navigation';
import { AppHeader } from './AppHeader';
import { MobileHeader } from './MobileHeader';
import { MobileTabBar } from './MobileTabBar';
import { Sidebar } from './Sidebar';

export type AppShellProps = {
  role: Role;
};

/**
 * Responsive application frame.
 *
 * Desktop (lg and up): fixed 264px rail, 76px header and centred content.
 * Mobile: 56px header, 16px gutters and a fixed 62px tab bar.
 */
export function AppShell({ role }: AppShellProps) {
  const config = roles[role];
  const { pathname } = useLocation();
  const current = getNavItem(role, pathname);
  const title = current.headerTitle ?? current.label;

  useEffect(() => {
    document.title = `${title} · Capacity Connect`;
  }, [title]);

  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main-content"
        className="sr-only fixed top-2 left-2 z-50 rounded-sm bg-surface px-3 py-2 text-label-s text-ink focus:not-sr-only"
      >
        Skip to content
      </a>

      <Sidebar config={config} className="fixed inset-y-0 left-0 z-40 hidden lg:flex" />

      <div className="flex min-h-dvh flex-col lg:pl-rail">
        <AppHeader config={config} title={title} className="sticky top-0 z-30 hidden lg:flex" />
        <MobileHeader config={config} className="sticky top-0 z-30 lg:hidden" />

        <main
          id="main-content"
          className="flex-1 px-4 pt-4 pb-[calc(62px+1.5rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-7 lg:pb-6"
        >
          <div className="mx-auto w-full max-w-content">
            <Outlet />
          </div>
        </main>
      </div>

      <MobileTabBar config={config} className="fixed inset-x-0 bottom-0 z-30 lg:hidden" />
    </div>
  );
}
