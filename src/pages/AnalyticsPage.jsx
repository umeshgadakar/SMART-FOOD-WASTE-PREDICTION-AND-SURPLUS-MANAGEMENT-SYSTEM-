import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, IndianRupee, Scale, Utensils } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getAnalytics } from '../api/mockApi';
import { useAppData } from '../context/AppDataContext';
import { addDays, formatDateShort, formatINR, formatKg, toISODate } from '../utils/formatters';
import Card from '../components/Card';
import StatCard from '../components/StatCard';
import Input from '../components/Input';
import Button from '../components/Button';
import SectionHeader from '../components/SectionHeader';
import ChartTooltip from '../components/ChartTooltip';
import ErrorCard from '../components/ErrorCard';
import { DashboardSkeleton } from '../components/Skeleton';

const REASON_SHORT_LABELS = {
  Overcooked: 'Overcooked',
  'Low Attendance': 'Low Attend.',
  Spoiled: 'Spoiled',
  'Preparation Waste': 'Prep Waste',
};

const BAR_PALETTE = ['#7A2B4B', '#C9915F', '#4F8A5B', '#582947'];

export default function AnalyticsPage() {
  const today = toISODate(new Date());
  const [startDate, setStartDate] = useState(addDays(today, -29));
  const [endDate, setEndDate] = useState(today);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { dashboardRefreshKey } = useAppData();

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAnalytics({ from: startDate, to: endDate });
      setData(res);
    } catch (err) {
      setError(err.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, dashboardRefreshKey]);

  const applyPreset = (days) => {
    setStartDate(addDays(today, -(days - 1)));
    setEndDate(today);
  };

  const totals = useMemo(() => {
    if (!data) return { totalWasteKg: 0, totalCostInr: 0, totalMealsSaved: 0 };
    const totalWasteKg = Number(
      (data.wasteTrend || []).reduce((s, d) => s + Number(d.wasteKg || 0), 0).toFixed(1)
    );
    const totalCostInr = Math.round(
      (data.costLostTrend || []).reduce((s, d) => s + Number(d.costInr || 0), 0)
    );
    const totalMealsSaved = (data.mealsSavedTrend || []).reduce(
      (s, d) => s + Number(d.mealsSaved || 0),
      0
    );
    return { totalWasteKg, totalCostInr, totalMealsSaved };
  }, [data]);

  const formattedWasteTrend = useMemo(
    () =>
      (data?.wasteTrend || []).map((d) => ({
        ...d,
        label: formatDateShort(d.date),
      })),
    [data]
  );

  const formattedCostTrend = useMemo(
    () =>
      (data?.costLostTrend || []).map((d) => ({
        ...d,
        label: formatDateShort(d.date),
      })),
    [data]
  );

  const formattedMealsSaved = useMemo(
    () =>
      (data?.mealsSavedTrend || []).map((d) => ({
        ...d,
        label: formatDateShort(d.date),
      })),
    [data]
  );

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Manager Overview"
        title="Kitchen Performance & Cost Analytics"
        subtitle="Explore waste volume, financial loss, root causes, and meals saved across custom date windows."
      />

      <Card className="bg-gradient-to-r from-cream-card via-cream-card to-blush/35 dark:from-surface-darkCard dark:to-surface-darkElevated">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:w-[440px]">
            <Input
              label="From Date"
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <Input
              label="To Date"
              type="date"
              value={endDate}
              min={startDate}
              max={today}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="secondary" size="sm" onClick={() => applyPreset(7)}>
              <Calendar className="h-3.5 w-3.5" />
              Last 7 days
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyPreset(14)}>
              Last 14 days
            </Button>
            <Button variant="secondary" size="sm" onClick={() => applyPreset(30)}>
              Last 30 days
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <DashboardSkeleton />
      ) : error || !data ? (
        <ErrorCard
          title="Could not load analytics"
          message={error || 'Unable to load analytics data.'}
          onRetry={loadAnalytics}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
            <StatCard
              label="Total Food Waste"
              value={formatKg(totals.totalWasteKg)}
              subtext={`${formattedWasteTrend.length} active days`}
              icon={Scale}
              tone="warm"
              sparkline={formattedWasteTrend.slice(-7).map((d) => d.wasteKg)}
            />
            <StatCard
              label="Total Cost Lost"
              value={formatINR(totals.totalCostInr)}
              subtext="Valued at configured item prices"
              icon={IndianRupee}
              tone="danger"
              sparkline={formattedCostTrend.slice(-7).map((d) => d.costInr)}
            />
            <StatCard
              label="Total Meals Saved"
              value={`${totals.totalMealsSaved}`}
              subtext="Prevented over-production"
              icon={Utensils}
              tone="neutral"
              sparkline={formattedMealsSaved.slice(-7).map((d) => d.mealsSaved)}
            />
          </div>

          <SectionHeader
            eyebrow="Deep Dive"
            title="Trends & Cost Breakdown"
            subtitle="Detailed daily trajectories and dish-level waste distribution."
          />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card
              eyebrow="Daily Volume"
              title="Waste Trend Over Time"
              subtitle="Daily leftover food (kg)"
              className="lg:col-span-6"
            >
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={320} minWidth={0}>
                  <AreaChart
                    data={formattedWasteTrend}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="wasteGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7A2B4B" stopOpacity={0.2} />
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
                    <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} kg`} />} />
                    <Area
                      type="monotone"
                      dataKey="wasteKg"
                      name="Waste"
                      stroke="#7A2B4B"
                      strokeWidth={3}
                      fill="url(#wasteGrad)"
                      dot={false}
                      activeDot={{ r: 5, fill: '#7A2B4B', stroke: '#FFF9F5', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              eyebrow="Financial Impact"
              title="Cost Lost Over Time"
              subtitle="Daily financial loss (INR)"
              className="lg:col-span-6"
            >
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={320} minWidth={0}>
                  <LineChart
                    data={formattedCostTrend}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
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
                    <Tooltip content={<ChartTooltip valueFormatter={(v) => formatINR(v)} />} />
                    <Line
                      type="monotone"
                      dataKey="costInr"
                      name="Cost Lost"
                      stroke="#C9915F"
                      strokeWidth={3}
                      dot={false}
                      activeDot={{ r: 5, fill: '#C9915F', stroke: '#FFF9F5', strokeWidth: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card
              eyebrow="Breakdown"
              title="Waste by Reason"
              subtitle="Selected period breakdown (kg)"
              className="lg:col-span-5"
            >
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={320} minWidth={0}>
                  <BarChart
                    data={(data.wasteByReason || []).map((r) => ({
                      ...r,
                      shortReason: REASON_SHORT_LABELS[r.reason] || r.reason,
                    }))}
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
                    <Bar dataKey="kg" name="Leftover" radius={[0, 8, 8, 0]} barSize={26}>
                      {(data.wasteByReason || []).map((entry, idx) => (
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

            <Card
              eyebrow="Menu Ranking"
              title="Item-wise Waste"
              subtitle="Top wasted dishes (kg)"
              className="lg:col-span-7"
            >
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={320} minWidth={0}>
                  <BarChart
                    data={data.itemWiseWaste || []}
                    layout="vertical"
                    margin={{ top: 10, right: 42, left: 10, bottom: 8 }}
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
                      dataKey="dish"
                      width={130}
                      tick={{ fontSize: 12, fill: '#3B2A2F', fontFamily: 'DM Sans' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<ChartTooltip valueFormatter={(v) => `${v} kg`} />} />
                    <Bar dataKey="wasteKg" name="Leftover" fill="#7A2B4B" radius={[0, 8, 8, 0]} barSize={20}>
                      <LabelList
                        dataKey="wasteKg"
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

          <Card
            eyebrow="Positive Impact"
            title="Meals Saved Over Time"
            subtitle="Daily portions saved via smart batching"
          >
            <div className="h-[320px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={320} minWidth={0}>
                <BarChart
                  data={formattedMealsSaved}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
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
                  <Bar
                    dataKey="mealsSaved"
                    name="Meals Saved"
                    fill="#4F8A5B"
                    radius={[8, 8, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
