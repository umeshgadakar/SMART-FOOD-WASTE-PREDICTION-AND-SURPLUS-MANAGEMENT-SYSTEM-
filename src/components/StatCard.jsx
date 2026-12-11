import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

const TONE_MAP = {
  brand: {
    iconBg: 'bg-blush/65 text-copper border border-copper/30 dark:bg-blush/35 dark:text-copper',
    sparkStroke: '#7A2B4B',
  },
  warm: {
    iconBg: 'bg-blush/65 text-copper border border-copper/30 dark:bg-blush/35 dark:text-copper',
    sparkStroke: '#C9915F',
  },
  danger: {
    iconBg: 'bg-blush/65 text-copper border border-copper/30 dark:bg-blush/35 dark:text-copper',
    sparkStroke: '#B3303A',
  },
  neutral: {
    iconBg: 'bg-blush/55 text-copper border border-copper/25 dark:bg-blush/30 dark:text-copper',
    sparkStroke: '#4F8A5B',
  },
};

function useCountUp(targetValue, duration = 650) {
  const [display, setDisplay] = useState(targetValue);

  useEffect(() => {
    const raw = String(targetValue ?? '');
    const match = raw.match(/^([^0-9.-]*)([-+]?\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (!match) {
      setDisplay(raw);
      return undefined;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplay(raw);
      return undefined;
    }

    const [, prefix, numStr, suffix] = match;
    const target = parseFloat(numStr.replace(/,/g, ''));
    if (Number.isNaN(target)) {
      setDisplay(raw);
      return undefined;
    }

    const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
    const hasComma = numStr.includes(',');
    let startTime = null;
    let rafId = null;

    const tick = (now) => {
      if (!startTime) startTime = now;
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;

      const formattedNum = hasComma
        ? new Intl.NumberFormat('en-IN', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          }).format(current)
        : current.toFixed(decimals);

      setDisplay(`${prefix}${formattedNum}${suffix}`);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(raw);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [targetValue, duration]);

  return display;
}

function MiniSparkline({ data, stroke }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 74;
  const height = 26;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0 opacity-85"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  tone = 'brand',
  trend,
  sparkline,
}) {
  const styles = TONE_MAP[tone] || TONE_MAP.brand;
  const animatedValue = useCountUp(value);

  const isPositiveTrend = trend?.direction === 'up';

  return (
    <div className="animate-fade-up flex flex-col justify-between rounded-2xl border border-blush bg-gradient-to-br from-[#FFF9F5] to-[#FFF3EC] p-6 shadow-soft transition-all duration-200 hover:-translate-y-1 hover:shadow-card dark:border-copper/20 dark:from-[#2A1A22] dark:to-[#24161D]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow-label">{label}</p>
          <p className="num-tabular mt-2.5 font-display text-[38px] font-bold leading-[1.1] tracking-tight text-maroon-heading dark:text-cream sm:text-[42px]">
            {animatedValue}
          </p>
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${styles.iconBg}`}
            aria-hidden="true"
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="min-w-0 space-y-1.5">
          {trend && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${
                isPositiveTrend
                  ? 'border-status-fresh/30 bg-status-fresh/10 text-status-fresh'
                  : 'border-status-expired/30 bg-status-expired/10 text-status-expired'
              }`}
            >
              {isPositiveTrend ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{trend.label}</span>
            </span>
          )}
          {subtext && (
            <p className="text-[13px] text-ink-muted dark:text-ink-muted">
              {subtext}
            </p>
          )}
        </div>
        {sparkline && (
          <MiniSparkline data={sparkline} stroke={styles.sparkStroke} />
        )}
      </div>
    </div>
  );
}
