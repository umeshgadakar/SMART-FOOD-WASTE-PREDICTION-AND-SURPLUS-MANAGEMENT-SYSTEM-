import { AlertTriangle, RefreshCw } from 'lucide-react';
import Button from './Button';

export default function ErrorCard({
  title = 'Unable to load data',
  message = 'Something went wrong while contacting the server.',
  onRetry,
  className = '',
}) {
  return (
    <div
      role="alert"
      className={`animate-fade-up flex flex-col items-center justify-center rounded-2xl border border-status-expired/30 bg-cream-card px-6 py-10 text-center shadow-soft dark:border-status-expired/35 dark:bg-surface-darkCard ${className}`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-status-expired/30 bg-status-expired/10 text-status-expired">
        <AlertTriangle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-[22px] font-semibold text-maroon-heading dark:text-cream">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-[15px] text-ink-muted dark:text-ink-muted">
        {message}
      </p>
      {onRetry && (
        <Button
          type="button"
          variant="secondary"
          className="mt-5"
          onClick={onRetry}
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>Try again</span>
        </Button>
      )}
    </div>
  );
}
