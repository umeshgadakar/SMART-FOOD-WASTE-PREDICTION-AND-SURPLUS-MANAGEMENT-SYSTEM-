import { Inbox } from 'lucide-react';

export default function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Items will appear once added.',
  action,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-copper/45 bg-cream/70 px-6 py-10 text-center dark:border-copper/30 dark:bg-surface-darkElevated/40">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-copper/30 bg-blush/45 text-maroon dark:bg-blush/20 dark:text-blush">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-lg font-normal text-maroon-heading dark:text-stone-100">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-sm text-ink-muted dark:text-stone-400">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
