import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { SignOutButton } from '../auth/SignOutButton';
import { cx } from '../../lib/cx';
import { signOut } from '../../lib/auth';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type SidebarProps = {
  config: RoleConfig;
  className?: string;
};

/**
 * Desktop rail: 264px deep-burgundy sidebar with brand, workspace card,
 * role menu, account card and version footer. Hidden below the lg breakpoint.
 */
export function Sidebar({ config, className }: SidebarProps) {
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
        'w-rail shrink-0 flex-col bg-brand-deep',
        className,
      )}
      aria-label={`${config.workspace} navigation`}
    >
      <div className="flex h-[86px] items-center gap-3 px-5 py-6">
        <div className="flex size-[38px] shrink-0 items-center justify-center rounded-[10px] bg-white shadow-xs">
          <img
            src="/brand/cc-logo.png"
            alt="Capacity Connect"
            className="size-full object-contain"
          />
        </div>
        <span className="flex flex-col">
          <span className="text-label-m text-inverse">CAPACITY CONNECT</span>
          <span className="text-eyebrow text-pink-300 uppercase">Skills That Compound</span>
        </span>
      </div>

      <div className="px-4">
        <div className="flex flex-col gap-0.5 rounded-md bg-burgundy-700 px-3.5 py-3">
          <span className="text-eyebrow text-pink-300 uppercase">Workspace</span>
          <span className="text-label-m text-inverse">{config.workspace}</span>
        </div>
      </div>

      <nav className="flex-1 px-4 pt-6" aria-label="Main menu">
        <p className="text-eyebrow text-pink-300 uppercase">Menu</p>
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
                    <span className="truncate">{item.label}</span>
                    {isActive && (
                      <span
                        className="ml-auto size-1.5 shrink-0 rounded-pill bg-accent"
                        aria-hidden="true"
                      />
                    )}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-auto border-t border-line px-4 py-4">
        <SignOutButton variant="secondary" />
      </div>

      <div className="px-4">
        <div className="flex items-center gap-2.5 rounded-md bg-burgundy-700 p-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-sm bg-accent text-label-s text-inverse">
            {config.initials}
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-label-s text-inverse">
              {config.userName}
            </span>
            <span className="truncate text-caption text-pink-300">
              {config.userRole}
            </span>
          </span>
          <button
            type="button"
            aria-label="Sign out"
            onClick={handleSignOut}
            disabled={signingOut}
            className="shrink-0 rounded-sm p-0.5 text-pink-200 transition-colors hover:text-inverse focus-visible:outline-2 focus-visible:outline-pink-300 disabled:opacity-50"
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </div>

      <div className="px-5 py-[18px]">
        <p className="text-caption text-pink-300">Capacity Connect v1.0</p>
      </div>
    </aside>
  );
}
