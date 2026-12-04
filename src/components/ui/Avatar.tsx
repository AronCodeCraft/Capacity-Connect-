import { cx } from '../../lib/cx';

export type AvatarProps = {
  initials: string;
  /** Pixel size. Figma uses 40 by default, 36 in the app header and 32 in lists. */
  size?: number;
  className?: string;
};

export function Avatar({ initials, size = 40, className }: AvatarProps) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-pill border border-line bg-accent-soft text-label-s text-brand',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
