import { useMemo, useState } from 'react';
import {
  DailyBlock,
  SessionStatus,
  TrackingCategory,
  TrackingSession,
  UserSettings,
} from '../core/types';
import {
  addDaysToDateKey,
  formatDurationCompact,
  formatLocalTime,
  getLocalDateKey,
} from '../core/timezone';
import { computeDailySummary } from '../core/analytics';
import {
  BrutalButton,
  CategoryBadge,
  MetricCard,
} from '../components/BrutalPrimitives';
import { SessionEditModal } from '../components/SessionEditModal';
import { ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';

interface HistoryScreenProps {
  settings: UserSettings;
  blocks: DailyBlock[];
  sessions: TrackingSession[];
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  onEditSession: (params: {
    session: TrackingSession;
    actualStartAt: string;
    actualEndAt: string;
    category: TrackingCategory;
    status: Exclude<SessionStatus, 'active'>;
  }) => Promise<void>;
}

export function HistoryScreen({
  settings,
  blocks,
  sessions,
  selectedDate,
  onSelectDate,
  onEditSession,
}: HistoryScreenProps) {
  const [editingSession, setEditingSession] = useState<TrackingSession | null>(null);

  const dayBlocks = useMemo(
    () =>
      blocks
        .filter((b) => getLocalDateKey(b.plannedStartAt, settings.timezone) === selectedDate)
        .sort(
          (a, b) =>
            new Date(a.plannedStartAt).getTime() - new Date(b.plannedStartAt).getTime()
        ),
    [blocks, selectedDate, settings.timezone]
  );

  const daySessions = useMemo(
    () =>
      sessions
        .filter((s) => getLocalDateKey(s.actualStartAt, settings.timezone) === selectedDate)
        .sort(
          (a, b) =>
            new Date(a.actualStartAt).getTime() - new Date(b.actualStartAt).getTime()
        ),
    [sessions, selectedDate, settings.timezone]
  );

  const summary = useMemo(
    () => computeDailySummary(selectedDate, blocks, sessions, settings.timezone),
    [selectedDate, blocks, sessions, settings.timezone]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink pb-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest opacity-70">
            Ledger Archive
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">History</h1>
        </div>

        <div className="flex items-center gap-2">
          <BrutalButton
            variant="default"
            onClick={() => onSelectDate(addDaysToDateKey(selectedDate, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </BrutalButton>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => e.target.value && onSelectDate(e.target.value)}
            className="border-2 border-ink bg-white px-3 py-1.5 font-mono text-sm font-black"
          />
          <BrutalButton
            variant="default"
            onClick={() => onSelectDate(addDaysToDateKey(selectedDate, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </BrutalButton>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <MetricCard
          label="Focus Recorded"
          value={formatDurationCompact(summary.actualFocusSeconds)}
          tone="focus"
        />
        <MetricCard
          label="Walk Recorded"
          value={formatDurationCompact(summary.actualWalkSeconds)}
          tone="walk"
        />
        <MetricCard
          label="Completion"
          value={`${summary.completionPercentage}%`}
          sublabel={`${summary.completedPlannedBlocks} / ${summary.totalScheduledBlocks}`}
        />
        <MetricCard
          label="Sessions Logged"
          value={daySessions.length}
          sublabel={`${summary.interruptedSessions} interrupted`}
        />
      </div>

      {/* Actual Sessions */}
      <div className="brutal-card bg-white p-4">
        <h2 className="text-sm font-black uppercase tracking-wider mb-3">
          Actual Tracking Sessions ({daySessions.length})
        </h2>
        {daySessions.length === 0 ? (
          <p className="text-xs font-bold opacity-65">No sessions recorded on {selectedDate}.</p>
        ) : (
          <div className="space-y-2">
            {daySessions.map((sess) => (
              <div
                key={sess.id}
                className="border-2 border-ink bg-canvas px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <CategoryBadge category={sess.category} />
                  <span className="font-mono text-xs font-black tabular-nums">
                    {formatLocalTime(sess.actualStartAt, settings.timezone)} –{' '}
                    {sess.actualEndAt
                      ? formatLocalTime(sess.actualEndAt, settings.timezone)
                      : 'Active'}
                  </span>
                  <span className="border border-ink bg-white px-2 py-0.5 text-[11px] font-black uppercase">
                    {sess.status}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-sm font-black tabular-nums">
                    {formatDurationCompact(sess.actualDurationSeconds)}
                  </span>
                  {sess.status !== 'active' && (
                    <BrutalButton variant="default" onClick={() => setEditingSession(sess)}>
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </BrutalButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Planned Timeline */}
      <div className="brutal-card bg-white p-4">
        <h2 className="text-sm font-black uppercase tracking-wider mb-3">
          Planned Schedule ({dayBlocks.length} blocks)
        </h2>
        {dayBlocks.length === 0 ? (
          <p className="text-xs font-bold opacity-65">No planned schedule stored for this date.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {dayBlocks.map((block) => (
              <div
                key={block.id}
                className="border-2 border-ink px-3 py-2 flex items-center justify-between bg-canvas"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black tabular-nums">
                    {formatLocalTime(block.plannedStartAt, settings.timezone)} –{' '}
                    {formatLocalTime(block.plannedEndAt, settings.timezone)}
                  </span>
                  <CategoryBadge category={block.category} />
                </div>
                <span className="text-[11px] font-black uppercase">{block.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {editingSession && (
        <SessionEditModal
          session={editingSession}
          timeZone={settings.timezone}
          onSave={onEditSession}
          onClose={() => setEditingSession(null)}
        />
      )}
    </div>
  );
}
