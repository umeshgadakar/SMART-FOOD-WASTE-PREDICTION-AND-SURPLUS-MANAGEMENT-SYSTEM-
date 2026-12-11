import { forwardRef, useId } from 'react';

const Select = forwardRef(function Select(
  { label, error, helper, id, options = [], children, className = '', ...props },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-[13px] font-medium text-ink dark:text-cream"
        >
          {label}
          {props.required && <span className="ml-1 text-status-expired">*</span>}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={Boolean(error)}
        className={`min-h-[48px] w-full rounded-xl border bg-cream px-4 py-2.5 text-[15px] text-ink transition-all focus:border-maroon focus:outline-none focus:ring-4 focus:ring-blush/70 dark:bg-surface-darkElevated dark:text-cream dark:focus:ring-maroon/30 ${
          error
            ? 'border-status-expired focus:border-status-expired focus:ring-status-expired/20'
            : 'border-copper/30 dark:border-copper/25'
        } ${className}`}
        {...props}
      >
        {options.length > 0
          ? options.map((opt) =>
              typeof opt === 'string' ? (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ) : (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              )
            )
          : children}
      </select>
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

export default Select;
