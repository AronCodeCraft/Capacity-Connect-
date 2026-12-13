import { forwardRef, useId } from 'react';
import type {
  TextareaHTMLAttributes,
  ReactNode,
} from 'react';
import { cx } from '../../lib/cx';

export type TextareaProps = Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'size'
> & {
  label?: string;
  helperText?: ReactNode;
  error?: string;
  containerClassName?: string;
};

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    {
      label,
      helperText,
      error,
      containerClassName,
      className,
      id,
      ...props
    },
    ref,
  ) {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    const messageId = `${textareaId}-message`;
    const hasMessage = Boolean(error || helperText);

    return (
      <div className={cx('flex w-full flex-col gap-2', containerClassName)}>
        {label && (
          <label htmlFor={textareaId} className="text-label-m text-ink">
            {label}
          </label>
        )}

        <div
          className={cx(
            'rounded-md border bg-surface px-3.5 py-3 transition-colors',
            error
              ? 'border-danger'
              : 'border-line focus-within:border-accent',
          )}
        >
          <textarea
            ref={ref}
            id={textareaId}
            aria-invalid={error ? true : undefined}
            aria-describedby={hasMessage ? messageId : undefined}
            className={cx(
              'w-full min-h-[100px] resize-y bg-transparent text-body-m text-ink outline-none',
              'placeholder:text-faint focus-visible:outline-none',
              'disabled:cursor-not-allowed disabled:opacity-60',
              className,
            )}
            {...props}
          />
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
  },
);