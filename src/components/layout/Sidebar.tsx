import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type SidebarProps = {
  config: RoleConfig;
  className?: string;
};

const SIDEBAR_COLLAPSED_KEY = 'cc-sidebar-collapsed';
const SIDEBAR_WIDTH_EXPANDED = 'w-rail';      // 264px
const SIDEBAR_WIDTH_COLLAPSED = 'w-[72px]';   // Collapsed width

/**
 * Desktop rail: deep-burgundy sidebar with collapsible brand, workspace card,
 * role menu (overflow-y-auto), account card with integrated sign-out, and version footer.
 * Hidden below the lg breakpoint.
 */
export function Sidebar({ config, className }: SidebarProps) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Load persisted state on mount
  useEffect(() => {
    const stored = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (stored !== null) {
      setCollapsed(stored === 'true');
    }
  }, []);

  // Persist state on change
  useEffect(() => {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed));
  }, [collapsed]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    navigate('/auth/sign-in', { replace: true });
    setSigningOut(false);
  }

  const railWidth = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  return (
    <aside
      className={cx(
        'shrink-0 flex-col bg-brand-deep transition-all duration-200 ease-out',
        railWidth,
        className,
      )}
      aria-label={`${config.workspace} navigation`}
    >
      {/* Brand header — collapses to icon-only */}
      <div className={cx(
        'flex h-[86px] items-center gap-3 px-5 py-6 transition-opacity duration-200',
        collapsed && 'justify-center px-3 opacity-0 pointer-events-none'
      )}>
        <div className="flex size-[38px] shrink-0 items-center justify-center rounded-lg bg-white shadow-xs">
          <img
            src="/brand/cc-logo.png"
            alt="Capacity Connect"
            className="size-full object-contain"
          />
        </div>
        {!collapsed && (
          <span className="flex flex-col min-w-0">
            <span className="text-label-m text-inverse truncate">CAPACITY CONNECT</span>
            <span className="text-eyebrow text-pink-300 uppercase truncate">Skills That Compound</span>
          </span>
        )}
      </div>

      {/* Workspace card */}
      <div className={cx('px-4 transition-opacity duration-200', collapsed && 'opacity-0 pointer-events-none h-0 overflow-hidden')}>
        <div className="flex flex-col gap-0.5 rounded-md bg-burgundy-700 px-3.5 py-3">
          <span className="text-eyebrow text-pink-300 uppercase">Workspace</span>
          <span className="text-label-m text-inverse truncate">{config.workspace}</span>
        </div>
      </div>

      {/* Navigation with overflow handling */}
      <nav className={cx(
        'flex-1 px-4 pt-6 overflow-y-auto',
        'transition-opacity duration-200',
        collapsed && 'opacity-0 pointer-events-none h-0 overflow-hidden'
      )} aria-label="Main menu">
        {!collapsed && <p className="text-eyebrow text-pink-300 uppercase px-3 mb-2">Menu</p>}
        <ul className="mt-1.5 flex flex-col gap-1">
          {config.nav.map((item) => (
            <li key={item.path}>
              <NavLink
                to={item.path}
                end={item.path === config.basePath}
                className={({ isActive }) =>
                  cx(
                    'group flex h-10 items-center gap-3 rounded-sm px-3 text-label-m transition-colors',
                    isActive
                      ? 'bg-surface text-ink'
                      : 'text-pink-200 hover:bg-burgundy-700',
                    collapsed && 'justify-center px-0',
                  )
                }
                title={collapsed ? item.label : undefined}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      name={item.icon}
                      size={18}
                      className={isActive ? 'text-accent' : 'text-pink-300'}
                    />
                    {!collapsed && (
                      <>
                        <span className="truncate">{item.label}</span>
                        {isActive && (
                          <span
                            className="ml-auto size-1.5 shrink-0 rounded-pill bg-accent"
                            aria-hidden="true"
                          />
                        )}
                      </>
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {/* Footer: user profile card with integrated sign-out */}
      <div className={cx('mt-auto border-t border-burgundy-700 px-4 py-4', collapsed && 'px-2')}>
        <div className="flex items-center gap-2.5 rounded-md bg-burgundy-700 p-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs">
            <img
              src="/brand/cc-logo.png"
              alt="Capacity Connect"
              className="size-full object-contain"
            />
          </div>
          {!collapsed && (
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-label-s text-inverse">
                {config.userName}
              </span>
              <span className="truncate text-caption text-pink-300">
                {config.userRole}
              </span>
            </span>
          )}
          <button
            type="button"
            aria-label={collapsed ? 'Sign out' : undefined}
            onClick={handleSignOut}
            disabled={signingOut}
            className={cx(
              'shrink-0 rounded-sm p-0.5 text-pink-200 transition-colors hover:text-inverse focus-visible:outline-2 focus-visible:outline-pink-300 disabled:opacity-50',
              collapsed && 'ml-auto',
            )}
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </div>

      {/* Version footer */}
      <div className={cx('px-5 py-[18px] text-center transition-opacity duration-200', collapsed && 'opacity-0 h-0 overflow-hidden')}>
        <p className="text-caption text-pink-300">Capacity Connect v1.0</p>
      </div>

      {/* Collapse/expand toggle button — always visible at bottom-right */}
      <button
        type="button"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={() => setCollapsed(c => !c)}
        className="absolute bottom-4 right-4 z-10 flex size-8 items-center justify-center rounded-full bg-burgundy-700 text-pink-200 hover:bg-burgundy-600 hover:text-inverse transition-colors focus-visible:outline-2 focus-visible:outline-pink-300 shadow-md"
        aria-expanded={!collapsed}
      >
        <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={18} />
      </button>
    </aside>
  );
}