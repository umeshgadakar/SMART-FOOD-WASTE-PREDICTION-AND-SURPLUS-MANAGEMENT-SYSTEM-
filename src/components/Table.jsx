import EmptyState from './EmptyState';

export default function Table({
  columns,
  data,
  keyExtractor = (row) => row.id,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your filters or adding a new entry.',
  emptyIcon,
  renderMobileCard,
}) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div>
      {/* Mobile stacked cards */}
      <div className="space-y-3 md:hidden">
        {data.map((row) =>
          renderMobileCard ? (
            <div key={keyExtractor(row)}>{renderMobileCard(row)}</div>
          ) : (
            <div
              key={keyExtractor(row)}
              className="rounded-xl border border-copper/25 bg-cream p-4 dark:border-copper/20 dark:bg-surface-darkElevated"
            >
              <div className="space-y-2">
                {columns.map((col) => (
                  <div
                    key={col.key}
                    className="flex items-center justify-between gap-3 text-[15px]"
                  >
                    <span className="text-[13px] font-medium text-ink-muted dark:text-ink-muted">
                      {col.header}
                    </span>
                    <span className="num-tabular text-right font-medium text-ink dark:text-cream">
                      {col.render ? col.render(row) : row[col.key]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        )}
      </div>

      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto rounded-xl border border-blush dark:border-copper/20 md:block">
        <table className="w-full border-collapse text-left text-[15px]">
          <thead>
            <tr className="border-b border-copper/25 bg-cream dark:border-copper/20 dark:bg-surface-darkElevated">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`whitespace-nowrap px-4 py-3.5 text-[12px] font-semibold uppercase tracking-[0.18em] text-copper ${col.align === 'right' ? 'text-right' : ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-blush/75 bg-cream-card dark:divide-copper/15 dark:bg-surface-darkCard">
            {data.map((row) => (
              <tr
                key={keyExtractor(row)}
                className="transition-colors hover:bg-blush/25 dark:hover:bg-surface-darkElevated/70"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`num-tabular px-4 py-4 text-ink dark:text-cream ${col.align === 'right' ? 'text-right' : ''}`}
                  >
                    {col.render ? col.render(row) : row[col.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
