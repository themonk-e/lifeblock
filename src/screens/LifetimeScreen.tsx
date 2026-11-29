import { useMemo } from 'react';
import { DailyBlock, TrackingSession, UserSettings } from '../core/types';
import { computeLifetimeAnalytics } from '../core/analytics';
import { formatDurationCompact } from '../core/timezone';
import { MetricCard } from '../components/BrutalPrimitives';

interface LifetimeScreenProps {
  settings: UserSettings;
  blocks: DailyBlock[];
  sessions: TrackingSession[];
  onDrillDownDate: (dateKey: string) => void;
}

export function LifetimeScreen({
  settings,
  blocks,
  sessions,
  onDrillDownDate,
}: LifetimeScreenProps) {
  const lifetime = useMemo(
    () => computeLifetimeAnalytics(blocks, sessions, settings.timezone),
    [blocks, sessions, settings.timezone]
  );

  const focusHours = (lifetime.lifetimeFocusSeconds / 3600).toFixed(1);
  const walkHours = (lifetime.lifetimeWalkSeconds / 3600).toFixed(1);

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-ink pb-4">
        <div className="text-xs font-black uppercase tracking-widest opacity-70">
          Cumulative Time Ledger
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Lifetime</h1>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Total Tracked Days"
          value={lifetime.totalTrackedDays}
          tone="primary"
        />
        <MetricCard
          label="Lifetime Focus"
          value={`${focusHours}h`}
          sublabel={formatDurationCompact(lifetime.lifetimeFocusSeconds)}
          tone="focus"
        />
        <MetricCard
          label="Lifetime Walking"
          value={`${walkHours}h`}
          sublabel={formatDurationCompact(lifetime.lifetimeWalkSeconds)}
          tone="walk"
        />
        <MetricCard
          label="Completed Blocks"
          value={lifetime.totalCompletedBlocks}
          sublabel={`${lifetime.totalInterruptedSessions} interrupted sessions`}
        />
      </div>

      <div className="brutal-card bg-white p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-black uppercase tracking-wider">
            Lifetime Calendar Heatmap
          </h2>
          <span className="text-xs font-bold opacity-70">
            {lifetime.dailyHeatmap.length} active days recorded
          </span>
        </div>

        {lifetime.dailyHeatmap.length === 0 ? (
          <p className="text-xs font-bold opacity-65">
            Complete your first tracking session to begin populating your lifetime ledger.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {lifetime.dailyHeatmap.map((cell) => {
              const totalMin = Math.round((cell.focusSeconds + cell.walkSeconds) / 60);
              let bg = 'bg-canvas';
              if (totalMin >= 240) bg = 'bg-primary text-white';
              else if (totalMin >= 120) bg = 'bg-focus';
              else if (totalMin > 0) bg = 'bg-walk';

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => onDrillDownDate(cell.dateKey)}
                  title={`${cell.dateKey}: ${totalMin}m (${cell.completedBlocks} blocks)`}
                  className={`h-8 w-8 border-2 border-ink font-mono text-[10px] font-black tabular-nums flex items-center justify-center ${bg}`}
                >
                  {cell.dateKey.slice(8)}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
