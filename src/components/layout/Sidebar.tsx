import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type SidebarProps = {
  config: RoleConfig;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  className?: string;
};

const SIDEBAR_WIDTH_EXPANDED = 'w-rail'; // 264px
const SIDEBAR_WIDTH_COLLAPSED = 'w-[76px]';

/**
 * Desktop rail: deep-burgundy sidebar with a white-badged emblem, workspace
 * card, collapsible role menu, user initials card with integrated sign-out,
 * and version footer. Hidden below the lg breakpoint.
 */
export function Sidebar({
  config,
  collapsed,
  onToggleCollapsed,
  className,
}: SidebarProps) {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    await signOut();
    navigate('/auth/sign-in', { replace: true });
    setSigningOut(false);
  }

  return (
    <aside
      className={cx(
        'shrink-0 flex-col bg-brand-deep transition-[width] duration-200 ease-out',
        collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED,
        className,
      )}
      aria-label={`${config.workspace} navigation`}
    >
      {/* Brand header — collapses to the centred emblem and expand control */}
      <div
        className={cx(
          'flex shrink-0 px-4 pt-4 pb-2',
          collapsed
            ? 'flex-col items-center gap-2 px-3'
            : 'h-[84px] items-center gap-2.5',
        )}
      >
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 overflow-hidden shadow-xs">
          <img
            src="/brand/cc-logo.png"
            alt="Capacity Connect"
            className="h-full w-full object-contain"
          />
        </div>
        {!collapsed && (
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-label-m text-inverse">
                CAPACITY CONNECT
              </span>
              <button
                type="button"
                onClick={onToggleCollapsed}
                aria-label="Collapse sidebar"
                aria-expanded="true"
                title="Collapse sidebar"
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-pink-200 transition-colors hover:bg-burgundy-700 hover:text-inverse focus-visible:outline-2 focus-visible:outline-pink-300"
              >
                <Icon name="chevronLeft" size={16} />
              </button>
            </div>
            <span className="truncate text-eyebrow text-pink-300 uppercase">
              Skills That Compound
            </span>
          </div>
        )}
        {collapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Expand sidebar"
            aria-expanded="false"
            title="Expand sidebar"
            className="flex size-8 shrink-0 items-center justify-center rounded-md bg-burgundy-700 text-pink-200 transition-colors hover:bg-burgundy-600 hover:text-inverse focus-visible:outline-2 focus-visible:outline-pink-300"
          >
            <Icon name="chevronRight" size={18} />
          </button>
        )}
      </div>

      {/* Workspace card — expanded only */}
      {!collapsed && (
        <div className="shrink-0 px-4 pb-1">
          <div className="flex flex-col gap-0.5 rounded-md bg-burgundy-700 px-3 py-2.5">
            <span className="text-eyebrow text-pink-300 uppercase">Workspace</span>
            <span className="truncate text-label-m text-inverse">
              {config.workspace}
            </span>
          </div>
        </div>
      )}

      {/* Navigation — icons remain visible and centred when collapsed */}
      <nav
        className={cx(
          'min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          collapsed ? 'px-2.5 pt-3' : 'px-4 pt-3',
        )}
        aria-label="Main menu"
      >
        {!collapsed && (
          <p className="mb-1.5 px-3 text-eyebrow text-pink-300 uppercase">Menu</p>
        )}
        <ul
          className={cx(
            'flex flex-col',
            collapsed ? 'items-center gap-1' : 'gap-0.5',
          )}
        >
          {config.nav.map((item) => (
            <li key={item.path} className="w-full">
              <NavLink
                to={item.path}
                end={item.path === config.basePath}
                title={collapsed ? item.label : undefined}
                aria-label={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cx(
                    'group flex h-9 items-center rounded-sm text-label-m transition-colors',
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3',
                    isActive
                      ? 'bg-surface text-accent'
                      : 'text-pink-200 hover:bg-burgundy-700',
                  )
                }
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
                        <span className={cx('truncate', isActive && 'font-semibold')}>
                          {item.label}
                        </span>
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

      {/* Footer: user initials + sign-out, stacked and centred when collapsed */}
      <div
        className={cx(
          'shrink-0 border-t border-burgundy-700',
          collapsed ? 'px-2.5 py-3' : 'px-4 py-3',
        )}
      >
        <div
          className={cx(
            'flex items-center rounded-md bg-burgundy-700',
            collapsed ? 'flex-col gap-1.5 px-1 py-2' : 'gap-2.5 p-2.5',
          )}
        >
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-pink-300/30 bg-pink-300/20 text-label-s font-semibold text-inverse"
            title={`${config.userName} · ${config.userRole}`}
            aria-hidden="true"
          >
            {config.initials}
          </span>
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
            aria-label="Sign out"
            title="Sign out"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex size-8 shrink-0 items-center justify-center rounded-md text-pink-200 transition-colors hover:bg-burgundy-600 hover:text-inverse focus-visible:outline-2 focus-visible:outline-pink-300 disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </div>

      {/* Version footer — expanded only */}
      {!collapsed && (
        <div className="shrink-0 px-4 pb-3 text-center">
          <p className="text-caption text-pink-300">Capacity Connect v1.0</p>
        </div>
      )}
    </aside>
  );
}
