import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Scale,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { predictDemand } from '../api/mockApi';
import { ENTRY_MEAL_TYPES } from '../utils/constants';
import { useToast } from '../context/ToastContext';
import { addDays, formatDateFull, toISODate } from '../utils/formatters';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Button from '../components/Button';
import Badge from '../components/Badge';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

export default function DemandPredictionPage() {
  const [date, setDate] = useState(addDays(toISODate(new Date()), 1));
  const [mealType, setMealType] = useState('Lunch');
  const [specialEvent, setSpecialEvent] = useState(false);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const { showToast } = useToast();

  const runPrediction = useCallback(
    async (showFeedback = false) => {
      if (!date) {
        showToast('Please select a target date.', 'error');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const prediction = await predictDemand({
          date,
          mealType,
          specialEvent,
        });
        setResult(prediction);
        if (showFeedback) {
          showToast(`Demand forecast updated for ${mealType}.`, 'success');
        }
      } catch (err) {
        const msg = err.message || 'Could not generate demand prediction.';
        setError(msg);
        if (showFeedback) showToast(msg, 'error');
      } finally {
        setLoading(false);
      }
    },
    [date, mealType, specialEvent, showToast]
  );

  useEffect(() => {
    runPrediction(false);
    // Initial forecast load on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    runPrediction(true);
  };

  const confidenceVariant =
    result?.confidence?.level === 'High'
      ? 'success'
      : result?.confidence?.level === 'Medium'
      ? 'warning'
      : 'danger';

  const deltaVsSma = result
    ? result.comparison.modelMeals - result.comparison.movingAverageMeals
    : 0;

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Forecasting Studio"
        title="Meal Demand Forecaster"
        subtitle="Select date, meal service, and campus conditions to compute optimal preparation batches."
      />

      <Card>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <Input
              label="Target Date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
            <Select
              label="Meal Type"
              value={mealType}
              options={ENTRY_MEAL_TYPES}
              onChange={(e) => setMealType(e.target.value)}
            />
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between self-end rounded-xl border border-copper/30 bg-cream px-4 py-2.5 dark:border-copper/25 dark:bg-surface-darkElevated">
              <span className="text-[15px] font-medium text-ink dark:text-cream">
                Special Event or Campus Holiday
              </span>
              <input
                type="checkbox"
                checked={specialEvent}
                onChange={(e) => setSpecialEvent(e.target.checked)}
                className="h-5 w-5 rounded accent-maroon"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={loading} size="lg" className="w-full sm:w-auto">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Predict</span>
            </Button>
          </div>
        </form>
      </Card>

      {loading && !result ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SkeletonBox className="h-64 rounded-2xl lg:col-span-8" />
          <SkeletonBox className="h-64 rounded-2xl lg:col-span-4" />
        </div>
      ) : error && !result ? (
        <ErrorCard
          title="Could not load forecast"
          message={error}
          onRetry={() => runPrediction(false)}
        />
      ) : result ? (
        <>
          <SectionHeader
            eyebrow="Prediction Result"
            title={`${result.mealType} Batch Guidance`}
            subtitle={`Prepared for ${formatDateFull(result.date)} · Model: ${result.modelVersion}`}
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="border-copper/35 bg-gradient-to-br from-cream-card via-cream-card to-blush/45 dark:border-copper/25 dark:from-surface-darkCard dark:to-surface-darkElevated lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="eyebrow-label">
                    Recommended Batch · {result.mealType}
                  </p>
                  <p className="mt-1 text-[13px] text-ink-muted dark:text-ink-muted">
                    For {formatDateFull(result.date)}
                  </p>
                </div>
                <Badge variant={confidenceVariant} icon={CheckCircle2}>
                  {result.confidence.level} · {result.confidence.percent}% Confidence
                </Badge>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
                <div className="rounded-xl border border-copper/30 bg-cream p-5 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="eyebrow-label">Prepare</p>
                  <p className="num-tabular mt-2 font-display text-[38px] font-bold leading-none text-maroon-heading dark:text-cream">
                    {result.predictedMeals}
                    <span className="ml-1.5 text-base font-medium">meals</span>
                  </p>
                  <p className="num-tabular mt-2 text-[13px] text-ink-muted dark:text-ink-muted">
                    Recommended: {result.recommendedQuantityKg} kg (incl. 5% buffer)
                  </p>
                </div>

                <div className="rounded-xl border border-blush bg-cream p-5 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="eyebrow-label">Confidence</p>
                  <p className="num-tabular mt-2 font-display text-[38px] font-bold leading-none text-ink dark:text-cream">
                    {result.confidence.percent}%
                  </p>
                  <p className="mt-2 text-[13px] text-ink-muted dark:text-ink-muted">
                    Level: {result.confidence.level}
                  </p>
                </div>

                <div className="rounded-xl border border-copper/30 bg-cream p-5 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <p className="eyebrow-label">Expected Waste</p>
                  <p className="num-tabular mt-2 font-display text-[38px] font-bold leading-none text-copper">
                    {result.expectedWasteKg}
                    <span className="ml-1.5 text-base font-medium">kg</span>
                  </p>
                  <p className="mt-2 text-[13px] text-ink-muted dark:text-ink-muted">
                    Based on 14-day meal waste rate
                  </p>
                </div>
              </div>
            </Card>

            <Card
              eyebrow="Benchmark"
              title="Model vs Moving Average"
              subtitle="Comparison against 7-day baseline"
              className="lg:col-span-4"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-xl border border-copper/30 bg-blush/45 px-4 py-3.5 dark:bg-blush/25">
                  <div className="flex items-center gap-2.5">
                    <TrendingUp className="h-5 w-5 text-maroon dark:text-cream" />
                    <span className="text-[15px] font-medium text-ink dark:text-cream">
                      FreshPlate Model
                    </span>
                  </div>
                  <span className="num-tabular font-display text-xl font-bold text-maroon-heading dark:text-cream">
                    {result.comparison.modelMeals} meals
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-blush bg-cream px-4 py-3.5 dark:border-copper/20 dark:bg-surface-darkElevated">
                  <div className="flex items-center gap-2.5">
                    <Activity className="h-5 w-5 text-copper" />
                    <span className="text-[15px] font-medium text-ink dark:text-cream">
                      Moving Average
                    </span>
                  </div>
                  <span className="num-tabular font-display text-xl font-semibold text-ink dark:text-cream">
                    {result.comparison.movingAverageMeals} meals
                  </span>
                </div>

                <div className="flex items-center gap-2.5 rounded-xl border border-copper/25 bg-cream/70 px-4 py-3 text-[13px] text-ink-muted dark:border-copper/20 dark:text-cream/85">
                  <Scale className="h-4 w-4 shrink-0 text-copper" />
                  <span>
                    Adjustment of{' '}
                    <strong className="num-tabular text-ink dark:text-cream">
                      {deltaVsSma >= 0 ? `+${deltaVsSma}` : deltaVsSma} meals
                    </strong>{' '}
                    vs static average avoids{' '}
                    {deltaVsSma < 0 ? 'over-cooking surplus' : 'mid-service stockouts'}.
                  </span>
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card
              eyebrow="Transparency"
              title="Why this number?"
              subtitle="Grouped feature importances summing to 100%"
              className="lg:col-span-7"
            >
              <div className="space-y-4">
                {result.factors.map((factor, idx) => {
                  const barColor =
                    idx % 3 === 0
                      ? 'bg-maroon'
                      : idx % 3 === 1
                      ? 'bg-copper'
                      : 'bg-status-fresh';

                  return (
                    <div key={factor.name} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[15px]">
                        <span className="font-medium text-ink dark:text-cream">
                          {factor.name}
                        </span>
                        <span className="num-tabular text-[13px] font-semibold text-maroon dark:text-copper">
                          {factor.impactPercent}%
                        </span>
                      </div>
                      <div className="h-3 w-full overflow-hidden rounded-full bg-blush/45 dark:bg-surface-darkElevated">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${Math.min(100, Math.max(4, factor.impactPercent))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card
              eyebrow="Kitchen Split"
              title="Recommended Dish Breakdown"
              subtitle="Allocated by 30-day historical share"
              className="lg:col-span-5"
            >
              {result.dishBreakdown && result.dishBreakdown.length > 0 ? (
                <div className="space-y-2.5">
                  {result.dishBreakdown.map((item) => (
                    <div
                      key={item.dish}
                      className="flex items-center justify-between rounded-xl border border-blush bg-cream px-4 py-2.5 dark:border-copper/20 dark:bg-surface-darkElevated"
                    >
                      <span className="text-[15px] font-medium text-ink dark:text-cream">
                        {item.dish}
                      </span>
                      <span className="num-tabular font-display text-lg font-semibold text-maroon-heading dark:text-copper">
                        {item.recommendedKg} kg
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[14px] text-ink-muted">
                  Dish-level split will appear once historical entries for {result.mealType} are logged.
                </p>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
