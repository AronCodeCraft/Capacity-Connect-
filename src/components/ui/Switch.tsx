import { forwardRef } from 'react';
import type { InputHTMLAttributes, ChangeEvent } from 'react';
import { cx } from '../../lib/cx';

export type SwitchProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label?: string;
  checked?: boolean;
  onChange?: (checked: boolean) => void;
};

export const Switch = forwardRef<HTMLInputElement, SwitchProps>(
  function Switch(
    {
      label,
      className,
      id,
      checked,
      onChange,
      disabled,
      ...props
    },
    ref,
  ) {
    const inputId = id || `switch-${Math.random().toString(36).slice(2)}`;

    return (
      <label className={cx('flex items-center gap-3 cursor-pointer', className)}>
        <span className="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          style={{
            borderColor: checked ? 'var(--color-accent)' : 'var(--color-line)',
            backgroundColor: checked ? 'var(--color-accent)' : 'transparent',
          }}
        >
          <span
            className="inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-150"
            style={{
              transform: checked ? 'translateX(20px)' : 'translateX(2px)',
            }}
          />
        </span>
        <input
          ref={ref}
          type="checkbox"
          id={inputId}
          checked={checked}
          onChange={(e: ChangeEvent<HTMLInputElement>) => onChange?.(e.target.checked)}
          disabled={disabled}
          className="sr-only"
          {...props}
        />
        {label && <span className="text-body-m text-ink">{label}</span>}
      </label>
    );
  },
);