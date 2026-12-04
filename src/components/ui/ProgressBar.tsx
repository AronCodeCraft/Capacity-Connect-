import { cx } from '../../lib/cx';

export type ProgressTone = 'accent' | 'brand';

export type ProgressBarProps = {
  /** Completion percentage between 0 and 100. */
  value: number;
  tone?: ProgressTone;
  label?: string;
  className?: string;
};

const tracks: Record<ProgressTone, string> = {
  accent: 'bg-subtle',
  brand: 'bg-burgundy-500',
};

const fills: Record<ProgressTone, string> = {
  accent: 'bg-accent',
  brand: 'bg-pink-300',
};

export function ProgressBar({
  value,
  tone = 'accent',
  label,
  className,
}: ProgressBarProps) {
  const percent = Math.min(100, Math.max(0, value));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      className={cx(
        'h-1.5 w-full overflow-hidden rounded-pill',
        tracks[tone],
        className,
      )}
    >
      <div
        className={cx('h-full rounded-pill', fills[tone])}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
