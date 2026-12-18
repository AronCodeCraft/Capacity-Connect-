import { cx } from '../../lib/cx';
import type { RoleConfig } from '../../lib/navigation';
import { Avatar, Icon } from '../ui';
import { NotificationBell } from '../notifications';
import { AppSearch } from '../search/AppSearch';

export type AppHeaderProps = {
  config: RoleConfig;
  userId?: string;
  title: string;
  className?: string;
};

/**
 * Desktop header: workspace eyebrow + page title on the left, search,
 * notifications and the account chip on the right.
 */
export function AppHeader({ config, title, className, userId = '' }: AppHeaderProps) {
  return (
    <header
      className={cx(
        'flex h-header items-center gap-4 border-b border-line bg-surface px-8',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="truncate text-eyebrow text-brand uppercase">
          {config.eyebrow}
        </p>
        <h1 className="truncate text-h3 text-ink">{title}</h1>
      </div>

      <AppSearch role={config.role} userId={userId} />

      <NotificationBell role={config.role} />

      <span className="hidden h-8 w-px shrink-0 bg-line xl:block" aria-hidden="true" />

      <button
        type="button"
        aria-label={`Account menu for ${config.userName}`}
        className="hidden w-48 shrink-0 items-center gap-2.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-accent lg:flex"
      >
        <Avatar initials={config.initials} size={36} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-label-s text-ink">{config.userName}</span>
          <span className="truncate text-caption text-muted">{config.userRole}</span>
        </span>
        <Icon name="chevronRight" size={16} className="text-faint" />
      </button>
    </header>
  );
}
