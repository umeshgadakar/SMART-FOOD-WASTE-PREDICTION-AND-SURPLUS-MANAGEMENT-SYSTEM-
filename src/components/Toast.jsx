import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const TOAST_STYLES = {
  success: {
    container: 'border-l-4 border-l-status-fresh border-copper/25 bg-cream-card text-ink dark:bg-surface-darkCard dark:text-stone-100',
    iconClass: 'text-status-fresh',
    Icon: CheckCircle2,
  },
  error: {
    container: 'border-l-4 border-l-status-expired border-copper/25 bg-cream-card text-ink dark:bg-surface-darkCard dark:text-stone-100',
    iconClass: 'text-status-expired',
    Icon: XCircle,
  },
  warning: {
    container: 'border-l-4 border-l-status-soon border-copper/25 bg-cream-card text-ink dark:bg-surface-darkCard dark:text-stone-100',
    iconClass: 'text-status-soon',
    Icon: AlertTriangle,
  },
  info: {
    container: 'border-l-4 border-l-maroon border-copper/25 bg-cream-card text-ink dark:bg-surface-darkCard dark:text-stone-100',
    iconClass: 'text-maroon dark:text-copper',
    Icon: Info,
  },
};

export default function ToastContainer({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-20 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 md:bottom-6 md:right-6"
    >
      {toasts.map((toast) => {
        const cfg = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
        const Icon = cfg.Icon;
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 shadow-card transition-all ${cfg.container}`}
          >
            <Icon className={`h-5 w-5 shrink-0 ${cfg.iconClass}`} aria-hidden="true" />
            <p className="flex-1 text-sm font-medium">{toast.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="flex h-8 w-8 items-center justify-center rounded-full text-ink-muted hover:bg-blush/50 hover:text-maroon dark:hover:bg-stone-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
