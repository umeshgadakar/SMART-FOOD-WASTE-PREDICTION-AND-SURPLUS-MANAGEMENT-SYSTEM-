import { forwardRef, useId } from 'react';

const Input = forwardRef(function Input(
  { label, error, helper, id, className = '', rightElement, ...props },
  ref
) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-[13px] font-medium text-ink dark:text-cream"
        >
          {label}
          {props.required && <span className="ml-1 text-status-expired">*</span>}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          className={`min-h-[48px] w-full rounded-xl border bg-cream px-4 py-2.5 text-[15px] text-ink placeholder:text-ink-muted/70 transition-all focus:border-maroon focus:outline-none focus:ring-4 focus:ring-blush/70 dark:bg-surface-darkElevated dark:text-cream dark:placeholder:text-ink-muted dark:focus:ring-maroon/30 ${
            error
              ? 'border-status-expired focus:border-status-expired focus:ring-status-expired/20'
              : 'border-copper/30 dark:border-copper/25'
          } ${rightElement ? 'pr-12' : ''} ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="mt-1.5 text-[13px] font-medium text-status-expired" role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="mt-1.5 text-[13px] text-ink-muted dark:text-ink-muted">{helper}</p>
      ) : null}
    </div>
  );
});

export default Input;
