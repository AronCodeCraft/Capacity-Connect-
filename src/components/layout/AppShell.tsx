import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { getNavItem, roles } from '../../lib/navigation';
import type { Role } from '../../lib/navigation';
import { ProfileProvider } from '../../lib/profile';
import { roleLabel, useCurrentProfile } from '../../lib/identity';
import { AppHeader } from './AppHeader';
import { MobileHeader } from './MobileHeader';
import { MobileTabBar } from './MobileTabBar';
import { Sidebar } from './Sidebar';
import { OfflineIndicator } from '../pwa';

export type AppShellProps = {
  role: Role;
};

const SIDEBAR_COLLAPSED_KEY = 'cc-sidebar-collapsed';

function readSidebarCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Responsive application frame.
 *
 * Desktop (lg and up): fixed 264px rail (76px when collapsed), 76px header and
 * centred content. Mobile: 56px header, 16px gutters and a fixed 62px tab bar.
 */
export function AppShell({ role }: AppShellProps) {
  const baseConfig = roles[role];
  const profile = useCurrentProfile(role);
  const config = {
    ...baseConfig,
    userName: profile?.fullName ?? baseConfig.userName,
    userRole: profile ? roleLabel(profile.role) : baseConfig.userRole,
    initials: profile?.initials ?? baseConfig.initials,
  };
  const { pathname } = useLocation();
  const current = getNavItem(role, pathname);
  const title = current.headerTitle ?? current.label;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);

  useEffect(() => {
    document.title = `${title} · Capacity Connect`;
  }, [title]);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // localStorage can be unavailable in restricted browsing contexts.
    }
  }, [sidebarCollapsed]);

  return (
    <ProfileProvider profile={profile}>
      <div className="min-h-dvh bg-canvas">
        <OfflineIndicator />
        <a
          href="#main-content"
          className="sr-only fixed top-2 left-2 z-50 rounded-sm bg-surface px-3 py-2 text-label-s text-ink focus:not-sr-only"
        >
          Skip to content
        </a>

        <Sidebar
          config={config}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
          className="fixed inset-y-0 left-0 z-40 hidden lg:flex"
        />

        <div
          className={cx(
            'flex min-h-dvh flex-col transition-[padding-left] duration-200 ease-out',
            sidebarCollapsed ? 'lg:pl-[76px]' : 'lg:pl-rail',
          )}
        >
          <AppHeader
            config={config}
            userId={profile?.id ?? ''}
            title={title}
            className="sticky top-0 z-30 hidden lg:flex"
          />
          <MobileHeader
            config={config}
            userId={profile?.id ?? ''}
            className="sticky top-0 z-30 lg:hidden"
          />

          <main
            id="main-content"
            className="flex-1 px-4 pt-4 pb-[calc(62px+1.5rem+env(safe-area-inset-bottom))] lg:px-8 lg:pt-7 lg:pb-6"
          >
            <div className="mx-auto w-full max-w-content">
              <Outlet />
            </div>
          </main>
        </div>

        <MobileTabBar
          config={config}
          className="fixed inset-x-0 bottom-0 z-30 lg:hidden"
        />
      </div>
    </ProfileProvider>
  );
}
