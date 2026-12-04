import { cx } from '../../lib/cx';
import type { RoleConfig } from '../../lib/navigation';
import { Avatar, Icon } from '../ui';

export type AppHeaderProps = {
  config: RoleConfig;
  title: string;
  className?: string;
};

/**
 * Desktop header: workspace eyebrow + page title on the left, search,
 * notifications and the account chip on the right.
 */
export function AppHeader({ config, title, className }: AppHeaderProps) {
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

      <form
        role="search"
        onSubmit={(event) => event.preventDefault()}
        className="hidden h-10 w-[280px] shrink-0 items-center gap-2 rounded-md border border-line bg-canvas px-3 focus-within:border-accent xl:flex"
      >
        <Icon name="search" size={18} className="text-faint" />
        <label htmlFor="app-search" className="sr-only">
          Search courses and people
        </label>
        <input
          id="app-search"
          type="search"
          placeholder="Search courses, people…"
          className="min-w-0 flex-1 bg-transparent text-body-s text-ink outline-none placeholder:text-faint [&::-webkit-search-cancel-button]:appearance-none"
        />
      </form>

      <button
        type="button"
        aria-label="Notifications"
        className="relative flex size-10 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon name="bell" size={18} />
        <span
          className="absolute top-[9px] right-[9px] size-[7px] rounded-pill bg-accent ring-2 ring-surface"
          aria-hidden="true"
        />
      </button>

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
