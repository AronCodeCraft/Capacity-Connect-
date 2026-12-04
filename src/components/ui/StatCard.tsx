import { cx } from '../../lib/cx';
import type { IconName } from './Icon';
import { Icon } from './Icon';

export type StatDeltaTone = 'success' | 'warning' | 'danger' | 'neutral';

export type StatCardProps = {
  label: string;
  value: string;
  delta?: string;
  period?: string;
  deltaTone?: StatDeltaTone;
  icon: IconName;
  className?: string;
};

const deltaTones: Record<StatDeltaTone, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-muted',
};

export function StatCard({
  label,
  value,
  delta,
  period,
  deltaTone = 'success',
  icon,
  className,
}: StatCardProps) {
  return (
    <div
      className={cx(
        'flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-5',
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="flex size-[34px] items-center justify-center rounded-sm bg-brand-soft text-accent">
          <Icon name={icon} />
        </span>
        <span className="text-label-s text-muted">{label}</span>
      </div>

      <p className="text-display-l text-ink">{value}</p>

      {(delta || period) && (
        <div className="flex items-center gap-1.5">
          {delta && (
            <span className={cx('text-label-s', deltaTones[deltaTone])}>
              {delta}
            </span>
          )}
          {period && <span className="text-caption text-muted">{period}</span>}
        </div>
      )}
    </div>
  );
}
