import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DailyBlock,
  PeriodFilter,
  TrackingSession,
  UserSettings,
} from '../core/types';
import {
  computePeriodAnalytics,
} from '../core/analytics';
import { formatDurationCompact, getLocalDateKey } from '../core/timezone';
import { BrutalButton, MetricCard } from '../components/BrutalPrimitives';

interface DashboardScreenProps {
  settings: UserSettings;
  blocks: DailyBlock[];
  sessions: TrackingSession[];
  onDrillDownDate: (dateKey: string) => void;
}

const FILTERS: PeriodFilter[] = ['DAY', 'WEEK', 'MONTH', 'YEAR'];

export function DashboardScreen({
  settings,
  blocks,
  sessions,
  onDrillDownDate,
}: DashboardScreenProps) {
  const [filter, setFilter] = useState<PeriodFilter>('WEEK');
  const todayKey = getLocalDateKey(new Date().toISOString(), settings.timezone);
  const [anchorDate, setAnchorDate] = useState(todayKey);

  const analytics = useMemo(
    () => computePeriodAnalytics(filter, anchorDate, blocks, sessions, settings.timezone),
    [filter, anchorDate, blocks, sessions, settings.timezone]
  );

  const chartData = useMemo(() => {
    if (filter === 'YEAR') {
      // Aggregate into 12 months for annual trends
      const months = new Map<string, { label: string; focusMin: number; walkMin: number }>();
      for (const day of analytics.dailyBreakdown) {
        const monthKey = day.dateKey.slice(0, 7);
        const cur = months.get(monthKey) ?? { label: monthKey, focusMin: 0, walkMin: 0 };
        cur.focusMin += Math.round(day.actualFocusSeconds / 60);
        cur.walkMin += Math.round(day.actualWalkSeconds / 60);
        months.set(monthKey, cur);
      }
      return Array.from(months.values());
    }

    return analytics.dailyBreakdown.map((d) => ({
      dateKey: d.dateKey,
      label: d.dateKey.slice(5),
      focusMin: Math.round(d.actualFocusSeconds / 60),
      walkMin: Math.round(d.actualWalkSeconds / 60),
      completionPct: d.completionPercentage,
    }));
  }, [analytics.dailyBreakdown, filter]);

  const monthHeatmapDays = useMemo(() => {
    const monthAnalytics = computePeriodAnalytics(
      'MONTH',
      anchorDate,
      blocks,
      sessions,
      settings.timezone
    );
    return monthAnalytics.dailyBreakdown;
  }, [anchorDate, blocks, sessions, settings.timezone]);

  const focusHours = (analytics.actualFocusSeconds / 3600).toFixed(1);
  const walkMinutes = Math.round(analytics.actualWalkSeconds / 60);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest opacity-70">
            Analytics
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Dashboard</h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={anchorDate}
            onChange={(e) => e.target.value && setAnchorDate(e.target.value)}
            className="border-2 border-ink bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
          />
          <div className="flex border-2 border-ink bg-white">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 text-xs font-black uppercase ${
                  filter === f ? 'bg-primary text-white' : 'bg-white text-ink hover:bg-muted'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard
          label="Actual Focus"
          value={`${focusHours}h`}
          sublabel={formatDurationCompact(analytics.actualFocusSeconds)}
          tone="focus"
        />
        <MetricCard
          label="Actual Walking"
          value={`${walkMinutes}m`}
          sublabel={`${analytics.completedWalkBlocks} walk blocks`}
          tone="walk"
        />
        <MetricCard
          label="Completion"
          value={`${analytics.completionPercentage}%`}
          sublabel={`${analytics.completedPlannedBlocks} / ${analytics.totalScheduledBlocks} blocks`}
          tone="primary"
        />
        <MetricCard
          label="Interrupted / Skipped"
          value={`${analytics.interruptedSessions} / ${analytics.skippedBlocks}`}
          sublabel={`${analytics.completedFocusBlocks} focus blocks done`}
          tone="interrupted"
        />
      </div>

      {/* Focus & Walk Comparison Chart */}
      <div className="brutal-card bg-white p-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-black uppercase tracking-wider">
            {filter === 'YEAR' ? 'Annual Trends (Minutes)' : 'Focus vs Walking (Minutes)'}
          </h2>
          <span className="text-xs font-bold opacity-70 tabular-nums">
            {analytics.startDateKey} → {analytics.endDateKey}
          </span>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              onClick={(state) => {
                const payload = state?.activePayload?.[0]?.payload as
                  | { dateKey?: string }
                  | undefined;
                if (payload?.dateKey) {
                  onDrillDownDate(payload.dateKey);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#171717" strokeOpacity={0.15} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#171717', fontSize: 11, fontWeight: 700 }}
                stroke="#171717"
              />
              <YAxis
                tick={{ fill: '#171717', fontSize: 11, fontWeight: 700 }}
                stroke="#171717"
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '2px solid #171717',
                  boxShadow: '3px 3px 0px #171717',
                  borderRadius: '0px',
                  fontWeight: 700,
                }}
              />
              <Bar dataKey="focusMin" name="Focus (min)" fill="#B8E5C5" stroke="#171717" strokeWidth={2} />
              <Bar dataKey="walkMin" name="Walk (min)" fill="#FFD35B" stroke="#171717" strokeWidth={2} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-[11px] font-bold opacity-65">
          Tip: Click any day bar (in Day/Week/Month view) to drill down into that date&apos;s timeline.
        </p>
      </div>

      {/* Monthly Heatmap */}
      <div className="brutal-card bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-black uppercase tracking-wider">
            Monthly Consistency Heatmap ({anchorDate.slice(0, 7)})
          </h2>
          <BrutalButton variant="default" onClick={() => onDrillDownDate(anchorDate)}>
            Inspect {anchorDate}
          </BrutalButton>
        </div>

        <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-16 gap-1.5">
          {monthHeatmapDays.map((day) => {
            const totalMin = Math.round(
              (day.actualFocusSeconds + day.actualWalkSeconds) / 60
            );
            let cellTone = 'bg-canvas';
            if (totalMin >= 240) cellTone = 'bg-primary text-white';
            else if (totalMin >= 120) cellTone = 'bg-focus';
            else if (totalMin > 0) cellTone = 'bg-walk';

            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => onDrillDownDate(day.dateKey)}
                title={`${day.dateKey}: ${totalMin}m tracked (${day.completionPercentage}%)`}
                className={`border-2 border-ink p-1.5 text-center font-mono text-[11px] font-black tabular-nums hover:translate-x-[1px] hover:translate-y-[1px] ${cellTone}`}
              >
                {day.dateKey.slice(8)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
