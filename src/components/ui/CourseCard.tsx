import { cx } from '../../lib/cx';
import { Card } from './Card';
import type { CardPadding, CardVariant } from './Card';
import { ProgressBar } from './ProgressBar';
import type { ReactNode } from 'react';

export type CourseCardProps = {
  variant?: CardVariant;
  padding?: CardPadding;
  eyebrow?: string;
  title: string;
  description?: string;
  meta?: string;
  /** Completion percentage between 0 and 100. */
  progress?: number;
  progressLabel?: string;
  footer?: ReactNode;
  className?: string;
};

export function CourseCard({
  variant = 'default',
  padding = 'md',
  eyebrow,
  title,
  description,
  meta,
  progress,
  progressLabel,
  footer,
  className,
}: CourseCardProps) {
  const isBrand = variant === 'brand';

  return (
    <Card
      variant={variant}
      padding={padding}
      className={cx('flex flex-col gap-3', className)}
    >
      {eyebrow && (
        <p
          className={cx(
            'text-eyebrow uppercase',
            isBrand ? 'text-pink-300' : 'text-accent',
          )}
        >
          {eyebrow}
        </p>
      )}

      <h3 className={cx('text-h3', isBrand ? 'text-inverse' : 'text-ink')}>
        {title}
      </h3>

      {description && (
        <p
          className={cx(
            'text-body-s',
            isBrand ? 'text-pink-200' : 'text-muted',
          )}
        >
          {description}
        </p>
      )}

      {meta && (
        <p
          className={cx(
            'text-caption',
            isBrand ? 'text-pink-200' : 'text-muted',
          )}
        >
          {meta}
        </p>
      )}

      {progress !== undefined && (
        <div className="flex flex-col gap-1.5">
          <ProgressBar
            value={progress}
            tone={isBrand ? 'brand' : 'accent'}
            label={progressLabel ?? `${progress}% complete`}
          />
          <p
            className={cx(
              'text-caption',
              isBrand ? 'text-pink-200' : 'text-muted',
            )}
          >
            {progressLabel ?? `${progress}% complete`}
          </p>
        </div>
      )}

      {footer}
    </Card>
  );
}
