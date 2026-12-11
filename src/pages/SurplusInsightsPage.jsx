import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Filter, IndianRupee, Lightbulb, Undo2 } from 'lucide-react';
import { getInsights } from '../api/mockApi';
import { ENTRY_MEAL_TYPES } from '../utils/constants';
import { useToast } from '../context/ToastContext';
import { formatINR } from '../utils/formatters';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Select from '../components/Select';
import EmptyState from '../components/EmptyState';
import SectionHeader from '../components/SectionHeader';
import ErrorCard from '../components/ErrorCard';
import { SkeletonBox } from '../components/Skeleton';

const PRIORITY_BADGE = {
  high: { variant: 'danger', label: 'High Priority' },
  medium: { variant: 'warning', label: 'Medium Priority' },
  low: { variant: 'success', label: 'Low Priority' },
};

const TYPE_LABEL = {
  reduce: 'Quantity Optimization',
  reuse: 'Safe Reuse',
  combo: 'Discounted Combo',
};

export default function SurplusInsightsPage() {
  const [items, setItems] = useState([]);
  const [appliedIds, setAppliedIds] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mealFilter, setMealFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');

  const { showToast } = useToast();

  const loadInsights = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {};
      if (mealFilter !== 'All') params.mealType = mealFilter;
      if (priorityFilter !== 'All') params.priority = priorityFilter;
      const res = await getInsights(params);
      setItems(res || []);
    } catch (err) {
      setError(err.message || 'Could not load surplus insights.');
    } finally {
      setLoading(false);
    }
  }, [mealFilter, priorityFilter]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const totalPotentialSaving = useMemo(
    () =>
      items
        .filter((i) => !appliedIds[i.id])
        .reduce((sum, i) => sum + Number(i.expectedSavingInr || 0), 0),
    [items, appliedIds]
  );

  const handleToggleApplied = (id) => {
    const nextApplied = !appliedIds[id];
    setAppliedIds((prev) => ({ ...prev, [id]: nextApplied }));
    showToast(
      nextApplied
        ? 'Marked recommendation as applied.'
        : 'Moved recommendation back to active list.',
      'success'
    );
  };

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Curated Guidance"
        title="Actionable Kitchen Insights"
        subtitle={
          <>
            Practical quantity, safe reuse, and combo actions — potential saving{' '}
            <strong className="num-tabular text-maroon dark:text-copper">
              {formatINR(totalPotentialSaving)}
            </strong>{' '}
            from active insights.
          </>
        }
      />

      <Card className="bg-gradient-to-r from-cream-card via-cream-card to-blush/35 dark:from-surface-darkCard dark:to-surface-darkElevated">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:max-w-xl">
          <Select
            label="Filter by Meal Type"
            value={mealFilter}
            onChange={(e) => setMealFilter(e.target.value)}
            options={['All', ...ENTRY_MEAL_TYPES]}
          />
          <Select
            label="Filter by Priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            options={[
              { value: 'All', label: 'All Priorities' },
              { value: 'high', label: 'High Priority' },
              { value: 'medium', label: 'Medium Priority' },
              { value: 'low', label: 'Low Priority' },
            ]}
          />
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <SkeletonBox key={i} className="h-52 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorCard
          title="Could not load insights"
          message={error}
          onRetry={loadInsights}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Filter}
          title="No matching insights"
          description="Try clearing your meal type or priority filters."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setMealFilter('All');
                setPriorityFilter('All');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {items.map((rec) => {
            const pBadge = PRIORITY_BADGE[rec.priority] || PRIORITY_BADGE.medium;
            const isApplied = Boolean(appliedIds[rec.id]);
            return (
              <article
                key={rec.id}
                className={`animate-fade-up flex flex-col justify-between rounded-2xl border p-6 shadow-soft transition-all duration-200 hover:-translate-y-1 hover:shadow-card ${
                  isApplied
                    ? 'border-blush bg-cream/70 opacity-80 dark:border-copper/20 dark:bg-surface-darkElevated/50'
                    : 'border-copper/25 bg-cream-card dark:border-copper/20 dark:bg-surface-darkCard'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={pBadge.variant}>{pBadge.label}</Badge>
                      <Badge variant="neutral">{rec.mealType}</Badge>
                      <span className="text-[12px] font-semibold uppercase tracking-wider text-copper">
                        {TYPE_LABEL[rec.type] || rec.type}
                      </span>
                    </div>
                    <span className="num-tabular inline-flex items-center gap-1 rounded-full border border-status-fresh/30 bg-status-fresh/12 px-3 py-1 text-[12px] font-semibold text-status-fresh">
                      <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                      Save {formatINR(rec.expectedSavingInr)}
                    </span>
                  </div>

                  <h3 className="mt-3.5 font-display text-[20px] font-semibold leading-[1.25] text-maroon-heading dark:text-cream">
                    {rec.title}
                  </h3>

                  <p className="mt-2 text-[15px] leading-[1.6] text-ink-muted dark:text-cream/80">
                    <span className="font-semibold text-ink dark:text-cream">
                      Why:{' '}
                    </span>
                    {rec.reason}
                  </p>

                  <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-blush bg-cream p-3.5 text-[14px] text-ink dark:border-copper/20 dark:bg-surface-darkElevated dark:text-cream">
                    <Lightbulb
                      className="mt-0.5 h-4 w-4 shrink-0 text-copper"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold">Action: </strong>
                      {rec.suggestedAction}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end border-t border-blush/70 pt-3.5 dark:border-copper/15">
                  <Button
                    variant={isApplied ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => handleToggleApplied(rec.id)}
                  >
                    {isApplied ? (
                      <>
                        <Undo2 className="h-4 w-4" aria-hidden="true" />
                        <span>Applied (Undo)</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>Mark Applied</span>
                      </>
                    )}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
