import { ArrowRight, Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-maroon text-cream hover:bg-maroon-hover shadow-soft uppercase tracking-[0.1em] font-semibold pl-5 pr-2',
  secondary:
    'bg-transparent text-maroon border border-maroon/75 hover:bg-blush/45 dark:text-blush dark:border-copper/60 dark:hover:bg-blush/20 font-medium',
  outline:
    'bg-transparent text-maroon border border-copper/60 hover:bg-blush/40 dark:text-copper dark:border-copper/50 dark:hover:bg-blush/20 font-medium',
  cream:
    'bg-cream-card text-maroon hover:bg-blush shadow-soft uppercase tracking-[0.1em] font-semibold pl-5 pr-2',
  warm:
    'bg-copper text-white hover:bg-[#B57B48] shadow-soft font-medium',
  danger:
    'bg-status-expired text-white hover:bg-[#94242D] shadow-soft font-medium',
  ghost:
    'bg-transparent text-ink hover:bg-blush/45 dark:text-cream dark:hover:bg-surface-darkElevated font-medium',
};

const SIZE_CLASSES = {
  sm: 'min-h-[40px] px-4 py-1.5 text-[12px]',
  md: 'min-h-[44px] px-5 py-2.5 text-[13px]',
  lg: 'min-h-[48px] px-6 py-3 text-[13px]',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const hasArrowBadge = variant === 'primary' || variant === 'cream';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`group inline-flex items-center justify-center gap-2.5 rounded-full transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      <span className="inline-flex items-center gap-2">{children}</span>
      {hasArrowBadge && !loading && (
        <span
          aria-hidden="true"
          className={`ml-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-xs transition-transform duration-200 group-hover:translate-x-0.5 ${
            variant === 'cream'
              ? 'bg-maroon text-cream'
              : 'bg-copper text-white'
          }`}
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}
