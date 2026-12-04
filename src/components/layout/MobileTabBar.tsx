import { NavLink } from 'react-router-dom';
import { cx } from '../../lib/cx';
import type { RoleConfig } from '../../lib/navigation';
import { Icon } from '../ui';

export type MobileTabBarProps = {
  config: RoleConfig;
  className?: string;
};

/** Fixed 62px bottom navigation shown below the lg breakpoint. */
export function MobileTabBar({ config, className }: MobileTabBarProps) {
  return (
    <nav
      aria-label="Primary"
      className={cx(
        'border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]',
        className,
      )}
    >
      <ul className="flex h-[62px]">
        {config.mobileNav.map((item) => (
          <li key={item.path} className="flex-1">
            <NavLink
              to={item.path}
              end={item.path === config.basePath}
              className={({ isActive }) =>
                cx(
                  'flex h-full flex-col items-center justify-center gap-1 text-label-s transition-colors',
                  isActive ? 'text-brand' : 'text-faint hover:text-muted',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    name={item.icon}
                    size={20}
                    className={isActive ? 'text-accent' : 'text-faint'}
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
