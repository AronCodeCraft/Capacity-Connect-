import { forwardRef, useId } from 'react';
import type {
  InputHTMLAttributes,
  ReactNode,
} from 'react';
import { cx } from '../../lib/cx';

export type InputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size'
> & {
  label?: string;
  helperText?: ReactNode;
  error?: string;
  /** Optional control aligned to the right of the label (for example “Show”). */
  labelAction?: ReactNode;
  startIcon?: ReactNode;
  endAdornment?: ReactNode;
  containerClassName?: string;
};

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    helperText,
    error,
    labelAction,
    startIcon,
    endAdornment,
    containerClassName,
    className,
    id,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const hasMessage = Boolean(error || helperText);

  return (
    <div className={cx('flex w-full flex-col gap-2', containerClassName)}>
      {(label || labelAction) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={inputId} className="text-label-m text-ink">
              {label}
            </label>
          )}
          {labelAction}
        </div>
      )}

      <div
        className={cx(
          'flex h-[46px] items-center gap-2 rounded-md border bg-surface px-3.5 transition-colors',
          error
            ? 'border-danger'
            : 'border-line focus-within:border-accent',
        )}
      >
        {startIcon && (
          <span className="flex shrink-0 items-center text-faint">
            {startIcon}
          </span>
        )}

        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={hasMessage ? messageId : undefined}
          className={cx(
            'min-w-0 flex-1 bg-transparent text-body-m text-ink outline-none',
            'placeholder:text-faint focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:opacity-60',
            className,
          )}
          {...props}
        />

        {endAdornment && (
          <span className="flex shrink-0 items-center">{endAdornment}</span>
        )}
      </div>

      {hasMessage && (
        <p
          id={messageId}
          className={cx(
            'text-caption',
            error ? 'text-danger' : 'text-muted',
          )}
        >
          {error ?? helperText}
        </p>
      )}
    </div>
  );
});
