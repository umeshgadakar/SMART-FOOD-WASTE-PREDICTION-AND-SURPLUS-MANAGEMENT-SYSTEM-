import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Coffee,
  Cookie,
  IndianRupee,
  Lightbulb,
  MoonStar,
  Scale,
  Sparkles,
  Sun,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getByMeal,
  getDashboardSummary,
  getExpiringSoon,
  getPredictedVsActual,
  getRecommendation,
  getTopWastedItems,
  getWasteByReason,
} from '../api/mockApi';
import { useAppData } from '../context/AppDataContext';
import {
  formatDateShort,
  formatINR,
  formatKg,
  getStatusBadgeFromKey,
} from '../utils/formatters';
import StatCard from '../components/StatCard';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import SectionHeader from '../components/SectionHeader';
import OrnamentalDivider from '../components/OrnamentalDivider';
import ChartTooltip from '../components/ChartTooltip';
import ErrorCard from '../components/ErrorCard';
import { DashboardSkeleton } from '../components/Skeleton';

const MEAL_ICONS = {
  Breakfast: Coffee,
  Lunch: Sun,
  Dinner: MoonStar,
  Snacks: Cookie,
};

const REASON_SHORT_LABELS = {
  Overcooked: 'Overcooked',
  'Low Attendance': 'Low Attend.',
  Spoiled: 'Spoiled',
  'Preparation Waste': 'Prep Waste',
};

const BAR_PALETTE = ['#7A2B4B', '#C9915F', '#4F8A5B', '#582947'];

function formatTrendChip(pct, { invertGood = false } = {}) {
  const num = Number(pct || 0);
  const abs = Math.abs(num).toFixed(1).replace(/\.0$/, '');
  const isUp = num >= 0;
  // For waste/cost, a downward trend is favourable (sage green); for demand/saved, upward is favourable
  const direction = invertGood ? (num <= 0 ? 'up' : 'down') : (num >= 0 ? 'up' : 'down');
  return {
    direction,
    label: `${isUp ? '+' : '-'}${abs}% vs last week`,
  };
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { dashboardRefreshKey } = useAppData();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        summary,
        predictedVsActual,
        wasteByReason,
        topWastedItems,
        byMeal,
        expiringSoon,
        recommendation,
      ] = await Promise.all([
        getDashboardSummary(),
        getPredictedVsActual(14),
        getWasteByReason(7),
        getTopWastedItems(5),
        getByMeal(),
        getExpiringSoon(3),
        getRecommendation(),
      ]);

      setData({
        summary,
        demandSeries14Days: (predictedVsActual || []).map((d) => ({
          date: d.date,
          label: formatDateShort(d.date),
          predicted: d.predictedMeals,
          actual: d.actualMeals,
        })),
        wasteByReason: wasteByReason || [],
        topWastedItems: topWastedItems || [],
        byMeal: byMeal || [],
        expiringSoon: expiringSoon || [],
        recommendation,
      });
    } catch (err) {
      setError(err.message || 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, dashboardRefreshKey]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error || !data) {
    return (
      <ErrorCard
        title="Could not load dashboard"
        message={error || 'Unable to load dashboard metrics.'}
        onRetry={loadDashboard}
      />
    );
  }

  const {
    summary,
    byMeal,
    demandSeries14Days,
    wasteByReason,
    topWastedItems,
    expiringSoon,
    recommendation,
  } = data;

  const formattedReasons = wasteByReason.map((r) => ({
    ...r,
    shortReason: REASON_SHORT_LABELS[r.reason] || r.reason,
  }));

  return (
    <div className="space-y-10">
      {/* Hero Banner */}
      <section className="animate-fade-up relative overflow-hidden rounded-3xl border border-copper/30 bg-gradient-to-br from-cream-card via-cream to-blush/70 p-6 shadow-soft dark:border-copper/25 dark:from-surface-darkCard dark:via-[#26171E] dark:to-blush/50 sm:p-8 lg:p-10">
        <svg
          aria-hidden="true"
          viewBox="0 0 320 240"
          fill="none"
          className="pointer-events-none absolute -right-4 top-1/2 hidden h-60 w-72 -translate-y-1/2 text-maroon opacity-[0.11] dark:text-copper dark:opacity-[0.14] md:block"
        >
          <path
            d="M285 20C220 72 170 132 135 225"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M228 66C202 56 184 62 175 80C198 86 218 82 228 66Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M204 104C228 100 247 110 250 130C228 132 210 122 204 104Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M180 138C155 128 136 135 128 154C150 160 168 155 180 138Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M162 174C185 170 202 182 204 202C182 202 167 192 162 174Z"
            stroke="currentColor"
            strokeWidth="1.4"
          />
          <path
            d="M92 40C72 86 64 134 72 198"
            stroke="#C9915F"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <circle cx="92" cy="40" r="4" stroke="#C9915F" strokeWidth="1.3" />
          <circle cx="80" cy="70" r="3" stroke="#C9915F" strokeWidth="1.2" />
          <circle cx="72" cy="102" r="3" stroke="#C9915F" strokeWidth="1.2" />
        </svg>

        <div className="relative z-10 max-w-2xl">
          <p className="eyebrow-label mb-2">Today at the Kitchen</p>
          <h2 className="font-display text-[32px] font-semibold leading-[1.15] text-maroon-heading dark:text-cream sm:text-[40px]">
            Cook right. Waste less.
          </h2>
          <p className="mt-3 text-[15px] leading-[1.6] text-ink dark:text-cream/85">
            {recommendation
              ? `${recommendation.title} — tomorrow's forecast is ${summary.predictedDemandTomorrowMeals} meals.`
              : `Tomorrow's predicted demand is ${summary.predictedDemandTomorrowMeals} meals across all services.`}
          </p>
          <div className="mt-6">
            <Link to="/predict">
              <Button size="lg">Predict Tomorrow</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Meal Category Circle Tiles */}
      <section aria-label="Today's waste by meal service" className="animate-fade-up">
        <div className="flex gap-5 overflow-x-auto pb-2 sm:gap-7">
          {byMeal.map((entry) => {
            const MealIcon = MEAL_ICONS[entry.mealType] || Utensils;
            return (
              <div
                key={entry.mealType}
                className="flex shrink-0 flex-col items-center text-center"
              >
                <div className="flex h-16 w-16 items-center justify-center rounded-full border border-copper/60 bg-cream-card text-maroon shadow-soft transition-transform duration-200 hover:-translate-y-0.5 dark:bg-surface-darkCard dark:text-copper sm:h-[72px] sm:w-[72px]">
                  <MealIcon className="h-6 w-6 text-copper" aria-hidden="true" />
                </div>
                <span className="mt-2 text-[14px] font-medium text-ink dark:text-cream">
                  {entry.mealType}
                </span>
                <span className="num-tabular text-[13px] text-ink-muted dark:text-ink-muted">
                  {formatKg(entry.wasteKg)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4 Summary KPI Stat Cards */}
      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Waste Today"
          value={formatKg(summary.wasteTodayKg)}
          subtext="Logged across today's meals"
          icon={Scale}
          tone="warm"
          trend={formatTrendChip(summary.trends?.wasteTodayPct, { invertGood: true })}
          sparkline={summary.sparklines?.wasteToday}
        />
        <StatCard
          label="Demand Tomorrow"
          value={`${summary.predictedDemandTomorrowMeals} meals`}
          subtext="All meal services combined"
          icon={TrendingUp}
          tone="brand"
          trend={formatTrendChip(summary.trends?.predictedDemandPct)}
          sparkline={summary.sparklines?.predictedDemand}
        />
        <StatCard
          label="Cost Lost This Week"
          value={formatINR(summary.costLostThisWeekInr)}
          subtext="Last 7 days leftover value"
          icon={IndianRupee}
          tone="danger"
          trend={formatTrendChip(summary.trends?.costLostPct, { invertGood: true })}
          sparkline={summary.sparklines?.costLost}
        />
        <StatCard
          label="Meals Saved This Month"
          value={`${summary.mealsSavedThisMonth}`}
          subtext="Through batch right-sizing"
          icon={Utensils}
          tone="neutral"
          trend={formatTrendChip(summary.trends?.mealsSavedPct)}
          sparkline={summary.sparklines?.mealsSaved}
        />
      </section>

      {/* Deep Maroon Smart Action Card */}
      {recommendation && (
        <section className="animate-fade-up relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#7A2B4B] to-[#5E1F39] p-6 text-cream shadow-card sm:p-7">
          <svg
            aria-hidden="true"
            viewBox="0 0 180 140"
            fill="none"
            className="pointer-events-none absolute right-6 top-1/2 hidden h-32 w-40 -translate-y-1/2 text-cream opacity-10 md:block"
          >
            <path
              d="M155 15C118 46 88 82 68 128"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M118 48C101 42 88 47 83 59C99 63 111 59 118 48Z"
              stroke="currentColor"
              strokeWidth="1.4"
            />
            <path
              d="M100 76C116 74 128 82 130 95C115 96 104 89 100 76Z"
              stroke="currentColor"
              strokeWidth="1.4"
            />
          </svg>

          <div className="relative z-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-copper/50 bg-cream/10 text-copper">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-copper/60 bg-copper/20 px-3 py-0.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-cream">
                    Smart Action
                  </span>
                  <span className="num-tabular inline-flex items-center rounded-full bg-copper px-3 py-0.5 text-[12px] font-semibold text-white">
                    Est. saving {formatINR(recommendation.expectedSavingInr)}
                  </span>
                </div>
                <h2 className="mt-2 font-display text-[22px] font-semibold leading-snug text-cream sm:text-[24px]">
                  {recommendation.title}
                </h2>
                <p className="mt-1 text-[15px] text-cream/85">
                  {recommendation.suggestedAction}
                </p>
              </div>
            </div>

            <Link to="/insights" className="shrink-0">
              <Button variant="cream" size="md" className="w-full sm:w-auto">
                View Insights
              </Button>
            </Link>
          </div>
        </section>
      )}

      {/* Plain Section Header */}
      <SectionHeader
        eyebrow="Our Insights"
        title="Waste & Demand Overview"
        subtitle="Two-week meal demand accuracy alongside primary causes of weekly kitchen waste."
      />

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          eyebrow="Forecast Accuracy"
          title="Predicted vs Actual Demand"
          subtitle="Last 14 days (total daily meals)"
          className="lg:col-span-8"
        >
          <div className="h-[320px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={320} minWidth={0}>
              <ComposedChart
                data={demandSeries14Days}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="maroonAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#7A2B4B" stopOpacity={0.18} />
                    <stop offset="100%" stopColor="#7A2B4B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" stroke="#F6D5D0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#6F5A60', fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#6F5A60', fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} meals`} />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ fontSize: '12px', fontFamily: 'DM Sans', paddingBottom: '12px' }}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Meals"
                  stroke="#7A2B4B"
                  strokeWidth={3}
                  fill="url(#maroonAreaGrad)"
                  dot={false}
                  activeDot={{ r: 5, fill: '#7A2B4B', stroke: '#FFF9F5', strokeWidth: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual Meals"
                  stroke="#C9915F"
                  strokeWidth={3}
                  strokeDasharray="6 4"
                  dot={false}
                  activeDot={{ r: 5, fill: '#C9915F', stroke: '#FFF9F5', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card
          eyebrow="Root Causes"
          title="Waste by Reason"
          subtitle="Last 7 days (kg)"
          className="lg:col-span-4"
        >
          <div className="h-[320px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={320} minWidth={0}>
              <BarChart
                data={formattedReasons}
                layout="vertical"
                margin={{ top: 10, right: 42, left: 4, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="4 4" stroke="#F6D5D0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 12, fill: '#6F5A60', fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="shortReason"
                  width={92}
                  tick={{ fontSize: 12, fill: '#3B2A2F', fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} kg`} />} />
                <Bar dataKey="kg" name="Waste" radius={[0, 8, 8, 0]} barSize={26}>
                  {formattedReasons.map((entry, idx) => (
                    <Cell
                      key={entry.reason}
                      fill={BAR_PALETTE[idx % BAR_PALETTE.length]}
                    />
                  ))}
                  <LabelList
                    dataKey="kg"
                    position="right"
                    formatter={(v) => `${v} kg`}
                    style={{ fontSize: '12px', fontWeight: 600, fill: '#3B2A2F', fontFamily: 'DM Sans' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <OrnamentalDivider />

      {/* Bottom widgets: Top 5 Wasted Items + Expiring Soon Top 3 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          eyebrow="Kitchen Focus"
          title="Top 5 Most Wasted Items"
          subtitle="Last 14 days by leftover weight"
          className="lg:col-span-6"
          action={
            <Link
              to="/entry"
              className="text-[12px] font-semibold uppercase tracking-[0.14em] text-maroon underline decoration-copper/60 underline-offset-4 hover:text-maroon-hover dark:text-blush"
            >
              Log entry
            </Link>
          }
        >
          <div className="space-y-3">
            {topWastedItems.map((entry, idx) => (
              <div
                key={entry.dish}
                className="flex items-center justify-between gap-3 rounded-xl border border-blush bg-cream/75 px-4 py-3 transition-colors hover:bg-blush/30 dark:border-copper/20 dark:bg-surface-darkElevated/60"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="num-tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-copper/40 bg-blush/55 font-display text-sm font-semibold text-maroon dark:bg-blush/20 dark:text-cream">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-ink dark:text-cream">
                      {entry.dish}
                    </p>
                    <p className="num-tabular text-[13px] text-ink-muted dark:text-ink-muted">
                      Est. loss {formatINR(entry.costInr)}
                    </p>
                  </div>
                </div>
                <span className="num-tabular shrink-0 font-display text-lg font-semibold text-maroon-heading dark:text-copper">
                  {formatKg(entry.wasteKg)}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card
          eyebrow="Pantry Watch"
          title="Expiring Soon"
          subtitle="3 nearest-expiry stock items"
          className="lg:col-span-6"
          action={
            <Link
              to="/inventory"
              className="text-[12px] font-semibold uppercase tracking-[0.14em] text-maroon underline decoration-copper/60 underline-offset-4 hover:text-maroon-hover dark:text-blush"
            >
              View inventory
            </Link>
          }
        >
          <div className="space-y-3">
            {expiringSoon.map((inv) => {
              const status = getStatusBadgeFromKey(inv.status, inv.daysLeft);
              return (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blush bg-cream/75 px-4 py-3 transition-colors hover:bg-blush/30 dark:border-copper/20 dark:bg-surface-darkElevated/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-ink dark:text-cream">
                      {inv.itemName}
                    </p>
                    <p className="num-tabular text-[13px] text-ink-muted dark:text-ink-muted">
                      {inv.quantity} {inv.unit} · Expires {formatDateShort(inv.expiryDate)}
                      {inv.daysLeft < 0
                        ? ` (${Math.abs(inv.daysLeft)}d overdue)`
                        : inv.daysLeft === 0
                        ? ' (Today)'
                        : ` (${inv.daysLeft}d left)`}
                    </p>
                  </div>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-copper/25 bg-blush/35 px-4 py-3 text-[13px] text-ink dark:border-copper/20 dark:bg-surface-darkElevated dark:text-cream">
            <Lightbulb className="h-4 w-4 shrink-0 text-copper" aria-hidden="true" />
            <span>
              Tip: Use items marked &ldquo;Use soon&rdquo; in today&apos;s Lunch or Dinner specials.
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}
