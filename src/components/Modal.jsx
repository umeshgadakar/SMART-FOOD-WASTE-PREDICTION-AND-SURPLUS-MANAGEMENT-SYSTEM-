import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3B2A2F]/40 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className={`flex h-full w-full flex-col bg-cream-card shadow-2xl dark:bg-surface-darkCard sm:h-auto sm:max-h-[90vh] sm:rounded-2xl sm:border sm:border-copper/30 dark:sm:border-copper/20 ${maxWidth}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-blush bg-gradient-to-r from-cream-card to-blush/25 px-5 py-4 dark:border-stone-800 dark:from-surface-darkCard dark:to-surface-darkElevated sm:rounded-t-2xl sm:px-6">
          <div>
            <h2
              id="modal-title"
              className="font-display text-[22px] font-semibold leading-[1.2] text-maroon-heading dark:text-maroon-heading"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-1 text-[13px] text-ink-muted dark:text-ink-muted">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-blush/50 hover:text-maroon dark:text-stone-300 dark:hover:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>
  );
}
