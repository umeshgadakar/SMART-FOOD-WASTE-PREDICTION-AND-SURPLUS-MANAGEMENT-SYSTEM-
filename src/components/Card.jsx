export default function Card({
  eyebrow,
  title,
  subtitle,
  action,
  children,
  className = '',
  padding = 'p-6',
}) {
  return (
    <section
      className={`animate-fade-up rounded-2xl border border-copper/25 bg-cream-card shadow-soft transition-all duration-200 hover:-translate-y-1 hover:shadow-card dark:border-copper/20 dark:bg-surface-darkCard ${padding} ${className}`}
    >
      {(eyebrow || title || subtitle || action) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {eyebrow && <p className="eyebrow-label mb-1">{eyebrow}</p>}
            {title && (
              <h2 className="font-display text-[20px] font-semibold leading-[1.2] text-maroon-heading dark:text-maroon-heading sm:text-[22px]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-1 text-[13px] leading-[1.5] text-ink-muted dark:text-ink-muted">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
