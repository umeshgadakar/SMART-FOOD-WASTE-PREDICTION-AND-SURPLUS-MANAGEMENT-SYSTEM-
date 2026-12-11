export default function ChartTooltip({ active, payload, label, valueFormatter }) {
  if (!active || !payload || !payload.length) return null;

  return (
    <div className="rounded-xl border border-copper/35 bg-cream-card px-4 py-3 shadow-card dark:border-copper/30 dark:bg-surface-darkCard">
      {label && (
        <p className="mb-1.5 font-display text-sm font-semibold text-maroon-heading dark:text-maroon-heading">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const val = valueFormatter
            ? valueFormatter(entry.value, entry.name, entry)
            : entry.value;
          return (
            <div
              key={`${entry.name}-${idx}`}
              className="flex items-center justify-between gap-4 text-[13px] text-ink dark:text-cream"
            >
              <span className="flex items-center gap-2 text-ink-muted dark:text-ink-muted">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: entry.color || '#7A2B4B' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="num-tabular font-semibold">{val}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
