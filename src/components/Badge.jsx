import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  XCircle,
} from 'lucide-react';

const VARIANTS = {
  success: {
    classes:
      'bg-[#4F8A5B]/12 text-[#3B6B45] border-[#4F8A5B]/30 dark:bg-[#4F8A5B]/20 dark:text-[#98CBA2] dark:border-[#4F8A5B]/40',
    Icon: CheckCircle2,
  },
  warning: {
    classes:
      'bg-[#D9942B]/14 text-[#9A6513] border-[#D9942B]/35 dark:bg-[#D9942B]/20 dark:text-[#F0BD68] dark:border-[#D9942B]/40',
    Icon: AlertTriangle,
  },
  danger: {
    classes:
      'bg-[#B3303A]/12 text-[#91232C] border-[#B3303A]/30 dark:bg-[#B3303A]/20 dark:text-[#E89197] dark:border-[#B3303A]/40',
    Icon: XCircle,
  },
  neutral: {
    classes:
      'bg-blush/45 text-ink border-copper/30 dark:bg-surface-darkElevated dark:text-stone-200 dark:border-copper/25',
    Icon: Clock,
  },
  info: {
    classes:
      'bg-maroon/10 text-maroon border-maroon/25 dark:bg-maroon/25 dark:text-blush dark:border-maroon/40',
    Icon: Info,
  },
};

export default function Badge({
  children,
  variant = 'neutral',
  icon: CustomIcon,
  className = '',
}) {
  const cfg = VARIANTS[variant] || VARIANTS.neutral;
  const Icon = CustomIcon || cfg.Icon;

  return (
    <span
      className={`num-tabular inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[12px] font-medium tracking-wide whitespace-nowrap ${cfg.classes} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}
