import { forwardRef } from 'react';
import type { HTMLAttributes } from 'react';
import { cx } from '../../lib/cx';

export type CardVariant = 'default' | 'brand' | 'subtle';
export type CardPadding = 'none' | 'sm' | 'md';

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant;
  padding?: CardPadding;
};

const variants: Record<CardVariant, string> = {
  default: 'border border-line bg-surface',
  brand: 'border border-line bg-brand',
  subtle: 'border border-transparent bg-subtle',
};

const paddings: Record<CardPadding, string> = {
  none: '',
  sm: 'p-5',
  md: 'p-6',
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant = 'default', padding = 'md', className, children, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cx(
        'rounded-lg',
        variants[variant],
        paddings[padding],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
});
