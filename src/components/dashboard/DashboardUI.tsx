import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cx } from '../../lib/cx';
import { Icon } from '../ui';

export type DashboardHeadingProps = {
  eyebrow: string;
  title: string;
  /** Mobile-only title. Falls back to the desktop title. */
  mobileTitle?: string;
  description: string;
  /** Mobile-only supporting copy. Falls back to the desktop copy. */
  mobileDescription?: string;
  actions?: ReactNode;
};

/**
 * Role dashboard heading. Desktop shows the greeting, supporting copy and
 * page actions; mobile shows the workspace eyebrow and a compact greeting.
 */
export function DashboardHeading({
  eyebrow,
  title,
  mobileTitle,
  description,
  mobileDescription,
  actions,
}: DashboardHeadingProps) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
      <div className="flex flex-col gap-[3px] lg:gap-1">
        <p className="text-eyebrow text-accent uppercase lg:hidden">{eyebrow}</p>
        <h2 className="text-h2 text-ink lg:text-h1">
          <span className="lg:hidden">{mobileTitle ?? title}</span>
          <span className="hidden lg:inline">{title}</span>
        </h2>
        <p className="text-caption text-muted lg:text-body-m">
          <span className="lg:hidden">
            {mobileDescription ?? description}
          </span>
          <span className="hidden lg:inline">{description}</span>
        </p>
      </div>

      {actions && (
        <div className="hidden shrink-0 items-center gap-2.5 lg:flex">
          {actions}
        </div>
      )}
    </div>
  );
}

export type MobileKpiProps = {
  label: string;
  value: string;
  meta: string;
  className?: string;
};

/** Compact two-column metric card used in the mobile dashboard layouts. */
export function MobileKpi({ label, value, meta, className }: MobileKpiProps) {
  return (
    <div
      className={cx(
        'flex min-h-[92px] flex-col gap-0.5 rounded-lg border border-line bg-surface p-3',
        className,
      )}
    >
      <span className="text-caption text-muted">{label}</span>
      <span className="text-h2 text-ink">{value}</span>
      <span className="text-caption text-muted">{meta}</span>
    </div>
  );
}

export type DashboardSectionHeadProps = {
  title: string;
  action?: ReactNode;
  className?: string;
};

/** Compact section row used by the mobile dashboards. */
export function DashboardSectionHead({
  title,
  action,
  className,
}: DashboardSectionHeadProps) {
  return (
    <div
      className={cx('flex h-5 items-center justify-between gap-2', className)}
    >
      <h3 className="text-label-m text-ink">{title}</h3>
      {action}
    </div>
  );
}

export type PanelHeadingProps = {
  title: string;
  description: string;
  action?: ReactNode;
};

/** Heading used at the top of desktop dashboard panels. */
export function PanelHeading({
  title,
  description,
  action,
}: PanelHeadingProps) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="text-h3 text-ink">{title}</h3>
        <p className="text-caption text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}

export type TextLinkProps = {
  to: string;
  children: ReactNode;
  icon?: 'arrowRight' | 'chevronRight';
  className?: string;
};

/** 12px inline dashboard action, optionally with a trailing icon. */
export function TextLink({
  to,
  children,
  icon = 'arrowRight',
  className,
}: TextLinkProps) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex shrink-0 items-center gap-1 text-label-s text-accent transition-colors hover:text-accent-hover',
        className,
      )}
    >
      {children}
      <Icon name={icon} size={14} />
    </Link>
  );
}

export type IconChipProps = {
  icon: Parameters<typeof Icon>[0]['name'];
  size?: number;
  iconSize?: number;
  tone?: 'brand' | 'neutral';
  className?: string;
};

/** Rounded square icon container used throughout the dashboards. */
export function IconChip({
  icon,
  size = 34,
  iconSize = 18,
  tone = 'brand',
  className,
}: IconChipProps) {
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center rounded-sm',
        tone === 'brand'
          ? 'bg-brand-soft text-accent'
          : 'bg-subtle text-muted',
        className,
      )}
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={iconSize} />
    </span>
  );
}
