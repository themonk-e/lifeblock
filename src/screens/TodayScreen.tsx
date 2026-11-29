import { useEffect, useMemo, useState } from 'react';
import {
  DailyBlock,
  SessionStatus,
  TrackingCategory,
  TrackingSession,
  UserSettings,
} from '../core/types';
import {
  formatDurationCompact,
  formatLocalTime,
  formatTimerClock,
  getLocalDateKey,
} from '../core/timezone';
import { generateDailySchedule } from '../core/schedule';
import {
  getActiveSession,
  getElapsedSeconds,
  getNextPendingBlock,
} from '../core/tracker';
import { computeDailySummary } from '../core/analytics';
import {
  BrutalButton,
  CategoryBadge,
  MetricCard,
} from '../components/BrutalPrimitives';
import { SessionEditModal } from '../components/SessionEditModal';
import {
  AlertTriangle,
  Check,
  Edit3,
  Play,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react';

interface TodayScreenProps {
  settings: UserSettings;
  blocks: DailyBlock[];
  sessions: TrackingSession[];
  onStartBlock: (block: DailyBlock | null, category: TrackingCategory) => Promise<void>;
  onCompleteActive: () => Promise<void>;
  onInterruptActive: () => Promise<void>;
  onSkipBlock: (block: DailyBlock) => Promise<void>;
  onResumeBlock: (block: DailyBlock) => Promise<void>;
  onEditSession: (params: {
    session: TrackingSession;
    actualStartAt: string;
    actualEndAt: string;
    category: TrackingCategory;
    status: Exclude<SessionStatus, 'active'>;
  }) => Promise<void>;
}

export function TodayScreen({
  settings,
  blocks,
  sessions,
  onStartBlock,
  onCompleteActive,
  onInterruptActive,
  onSkipBlock,
  onResumeBlock,
  onEditSession,
}: TodayScreenProps) {
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());
  const [editingSession, setEditingSession] = useState<TrackingSession | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const todayKey = useMemo(
    () => getLocalDateKey(nowIso, settings.timezone),
    [nowIso, settings.timezone]
  );

  const todayBlocks = useMemo(
    () =>
      blocks
        .filter((b) => getLocalDateKey(b.plannedStartAt, settings.timezone) === todayKey)
        .sort(
          (a, b) =>
            new Date(a.plannedStartAt).getTime() - new Date(b.plannedStartAt).getTime()
        ),
    [blocks, todayKey, settings.timezone]
  );

  const scheduleMeta = useMemo(
    () =>
      generateDailySchedule({
        dateKey: todayKey,
        config: settings,
        timeZone: settings.timezone,
        userId: settings.userId,
      }),
    [todayKey, settings]
  );

  const activeSession = useMemo(() => getActiveSession(sessions), [sessions]);
  const nextPendingBlock = useMemo(() => getNextPendingBlock(todayBlocks), [todayBlocks]);

  const summary = useMemo(
    () => computeDailySummary(todayKey, blocks, sessions, settings.timezone),
    [todayKey, blocks, sessions, settings.timezone]
  );

  const remainingBlocks = todayBlocks.filter((b) => b.status === 'pending').length;

  const sessionsByBlockId = useMemo(() => {
    const map = new Map<string, TrackingSession[]>();
    for (const s of sessions) {
      if (s.blockId) {
        const list = map.get(s.blockId) ?? [];
        list.push(s);
        map.set(s.blockId, list);
      }
    }
    return map;
  }, [sessions]);

  const currentClock = new Intl.DateTimeFormat('en-US', {
    timeZone: settings.timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(nowIso));

  const currentDateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: settings.timezone,
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(nowIso));

  // Merge planned blocks and lunch exclusion chronologically
  type TimelineEntry =
    | { type: 'BLOCK'; sortAt: number; block: DailyBlock }
    | { type: 'LUNCH'; sortAt: number; startAt: string; endAt: string; durationMinutes: number };

  const timelineEntries = useMemo(() => {
    const items: TimelineEntry[] = todayBlocks.map((block) => ({
      type: 'BLOCK',
      sortAt: new Date(block.plannedStartAt).getTime(),
      block,
    }));
    if (scheduleMeta.lunch) {
      items.push({
        type: 'LUNCH',
        sortAt: new Date(scheduleMeta.lunch.startAt).getTime(),
        startAt: scheduleMeta.lunch.startAt,
        endAt: scheduleMeta.lunch.endAt,
        durationMinutes: scheduleMeta.lunch.durationMinutes,
      });
    }
    return items.sort((a, b) => a.sortAt - b.sortAt);
  }, [todayBlocks, scheduleMeta.lunch]);

  return (
    <div className="space-y-6">
      {/* Header: Date & Live Clock */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest opacity-70">
            Daily Ledger
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            {currentDateLabel}
          </h1>
        </div>
        <div className="brutal-card-sm bg-white px-4 py-2 text-right">
          <div className="text-[10px] font-black uppercase tracking-wider opacity-70">
            {settings.timezone}
          </div>
          <div className="font-mono text-xl sm:text-2xl font-black tabular-nums">
            {currentClock}
          </div>
        </div>
      </div>

      {/* Daily Progress Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard
          label="Focused Today"
          value={formatDurationCompact(summary.actualFocusSeconds)}
          sublabel={`Target ${settings.dailyFocusTarget}m`}
          tone="focus"
        />
        <MetricCard
          label="Walking Today"
          value={formatDurationCompact(summary.actualWalkSeconds)}
          sublabel={`Target ${settings.dailyMovementTarget}m`}
          tone="walk"
        />
        <MetricCard
          label="Completed Blocks"
          value={`${summary.completedPlannedBlocks} / ${summary.totalScheduledBlocks}`}
          sublabel={`${summary.completionPercentage}% complete`}
        />
        <MetricCard
          label="Remaining Planned"
          value={remainingBlocks}
          sublabel={`${scheduleMeta.remainingBufferMinutes}m buffer`}
          tone="break"
        />
      </div>

      {/* Active Session Controller OR Next Planned Block */}
      {activeSession ? (
        <div
          className={`brutal-card p-5 ${
            activeSession.category === 'FOCUS' ? 'bg-focus' : 'bg-walk'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-3 w-3 border-2 border-ink bg-primary animate-pulse" />
                <span className="text-xs font-black uppercase tracking-widest">
                  Active Session
                </span>
                <CategoryBadge category={activeSession.category} />
              </div>
              <div className="mt-2 font-mono text-4xl sm:text-5xl font-black tabular-nums">
                {formatTimerClock(getElapsedSeconds(activeSession, nowIso))}
              </div>
              <div className="mt-1 text-xs font-bold tabular-nums opacity-80">
                Started at {formatLocalTime(activeSession.actualStartAt, settings.timezone)}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <BrutalButton variant="primary" onClick={onCompleteActive}>
                <Check className="h-4 w-4" />
                Complete
              </BrutalButton>
              <BrutalButton variant="interrupted" onClick={onInterruptActive}>
                <Square className="h-4 w-4" />
                Interrupt
              </BrutalButton>
            </div>
          </div>
        </div>
      ) : nextPendingBlock ? (
        <div className="brutal-card bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black uppercase tracking-widest opacity-70">
                  Next Planned Block
                </span>
                <CategoryBadge category={nextPendingBlock.category} />
              </div>
              <div className="mt-2 font-mono text-2xl sm:text-3xl font-black tabular-nums">
                {formatLocalTime(nextPendingBlock.plannedStartAt, settings.timezone)} –{' '}
                {formatLocalTime(nextPendingBlock.plannedEndAt, settings.timezone)}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <BrutalButton
                variant="primary"
                onClick={() => onStartBlock(nextPendingBlock, nextPendingBlock.category)}
              >
                <Play className="h-4 w-4" />
                Start {nextPendingBlock.category}
              </BrutalButton>
              <BrutalButton variant="default" onClick={() => onSkipBlock(nextPendingBlock)}>
                <SkipForward className="h-4 w-4" />
                Skip
              </BrutalButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="brutal-card bg-white p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-black uppercase">All Planned Blocks Resolved</div>
            <p className="text-xs font-bold opacity-70 mt-1">
              You can still start an unscheduled Focus or Walk session manually.
            </p>
          </div>
          <div className="flex gap-2">
            <BrutalButton variant="focus" onClick={() => onStartBlock(null, 'FOCUS')}>
              <Play className="h-4 w-4" />
              Start Focus
            </BrutalButton>
            <BrutalButton variant="walk" onClick={() => onStartBlock(null, 'WALK')}>
              <Play className="h-4 w-4" />
              Start Walk
            </BrutalButton>
          </div>
        </div>
      )}

      {/* Chronological Timeline */}
      <div>
        <h2 className="text-sm font-black uppercase tracking-widest mb-3">
          Chronological Timeline ({todayBlocks.length} blocks)
        </h2>

        <div className="space-y-2.5">
          {timelineEntries.map((entry) => {
            if (entry.type === 'LUNCH') {
              return (
                <div
                  key="lunch-exclusion"
                  className="brutal-card-sm bg-break px-4 py-3 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs sm:text-sm font-black tabular-nums">
                      {formatLocalTime(entry.startAt, settings.timezone)} –{' '}
                      {formatLocalTime(entry.endAt, settings.timezone)}
                    </span>
                    <CategoryBadge category="LUNCH" />
                  </div>
                  <span className="text-xs font-black uppercase opacity-80">
                    Fixed Exclusion ({entry.durationMinutes}m)
                  </span>
                </div>
              );
            }

            const block = entry.block;
            const blockSessions = sessionsByBlockId.get(block.id) ?? [];
            const isBlockActive = activeSession?.blockId === block.id;
            const isNext = !activeSession && nextPendingBlock?.id === block.id;

            let bgClass = 'bg-white';
            if (isBlockActive) {
              bgClass = block.category === 'FOCUS' ? 'bg-focus' : 'bg-walk';
            } else if (block.status === 'completed') {
              bgClass = block.category === 'FOCUS' ? 'bg-focus/60' : 'bg-walk/60';
            } else if (block.status === 'interrupted') {
              bgClass = 'bg-interrupted/70';
            } else if (block.status === 'skipped') {
              bgClass = 'bg-muted opacity-75';
            }

            return (
              <div
                key={block.id}
                className={`brutal-card-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${bgClass} ${
                  isBlockActive ? 'ring-2 ring-primary' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xs sm:text-sm font-black tabular-nums">
                    {formatLocalTime(block.plannedStartAt, settings.timezone)} –{' '}
                    {formatLocalTime(block.plannedEndAt, settings.timezone)}
                  </span>
                  <CategoryBadge category={block.category} />
                  <span className="text-xs font-black uppercase px-2 py-0.5 border border-ink bg-white">
                    {block.status}
                  </span>
                  {isNext && (
                    <span className="text-[11px] font-black uppercase text-primary">
                      • NEXT UP
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {blockSessions.map((sess) => (
                    <div
                      key={sess.id}
                      className="inline-flex items-center gap-1.5 border border-ink bg-white px-2 py-1 text-xs font-bold tabular-nums"
                    >
                      {sess.status === 'interrupted' && (
                        <AlertTriangle className="h-3.5 w-3.5 text-ink" />
                      )}
                      <span>
                        Actual:{' '}
                        {sess.status === 'active'
                          ? formatTimerClock(getElapsedSeconds(sess, nowIso))
                          : formatDurationCompact(sess.actualDurationSeconds)}
                      </span>
                      {sess.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => setEditingSession(sess)}
                          className="ml-1 hover:text-primary"
                          title="Edit session"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}

                  {block.status === 'pending' && !activeSession && (
                    <>
                      <BrutalButton
                        variant="primary"
                        onClick={() => onStartBlock(block, block.category)}
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start
                      </BrutalButton>
                      <BrutalButton variant="default" onClick={() => onSkipBlock(block)}>
                        <SkipForward className="h-3.5 w-3.5" />
                        Skip
                      </BrutalButton>
                    </>
                  )}

                  {block.status === 'interrupted' && !activeSession && (
                    <BrutalButton variant="primary" onClick={() => onResumeBlock(block)}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Resume
                    </BrutalButton>
                  )}
                </div>
              </div>
            );
          })}
        </div>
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
