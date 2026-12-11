import OrnamentalDivider from './OrnamentalDivider';

export default function SectionHeader({
  eyebrow,
  title,
  subtitle,
  action,
  className = '',
}) {
  return (
    <div className={`animate-fade-up ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          {eyebrow && <p className="eyebrow-label mb-1.5">{eyebrow}</p>}
          <h2 className="font-display text-[32px] font-semibold leading-[1.2] tracking-tight text-maroon-heading dark:text-maroon-heading sm:text-[38px]">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1.5 text-[15px] leading-[1.6] text-ink-muted dark:text-ink-muted">
              {subtitle}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <OrnamentalDivider align="left" className="mt-2.5" />
    </div>
  );
}
